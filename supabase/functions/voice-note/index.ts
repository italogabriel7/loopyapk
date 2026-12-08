// Áudio → transcrição → nota ou compromisso (o app pede confirmação antes de criar o compromisso).
//
// Transcrição: qualquer serviço compatível com POST /audio/transcriptions (formato OpenAI),
// configurado por secrets:
//   TRANSCRIBE_URL      ex.: https://api.groq.com/openai/v1/audio/transcriptions
//   TRANSCRIBE_API_KEY
//   TRANSCRIBE_MODEL    ex.: whisper-large-v3 (padrão: whisper-1)
// Também aceita { text } em JSON (texto digitado), que pula a transcrição.
import { z } from 'npm:zod@3.25.76';
import { askJSON } from '../_shared/ai.ts';
import { requireUser } from '../_shared/auth.ts';
import { env, handler, HttpError, json } from '../_shared/http.ts';
import { nowText } from '../_shared/time.ts';
import { takeQuota } from '../_shared/usage.ts';

const MAX_AUDIO = 10 * 1024 * 1024;

const Out = z.object({
  tipo: z.enum(['nota', 'compromisso']),
  titulo: z.string().min(1).max(120),
  conteudo_markdown: z.string(),
  data_hora_iso: z.string().nullable()
});
const OUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tipo', 'titulo', 'conteudo_markdown', 'data_hora_iso'],
  properties: {
    tipo: { type: 'string', enum: ['nota', 'compromisso'] },
    titulo: { type: 'string', description: 'Título curto, sem data/hora. Ex.: "Dentista"' },
    conteudo_markdown: { type: 'string', description: 'O conteúdo organizado em markdown (listas quando fizer sentido). Pode ser vazio para compromissos simples.' },
    data_hora_iso: {
      anyOf: [{ type: 'string' }, { type: 'null' }],
      description: 'Só para compromisso: data e hora em ISO 8601 com o offset do fuso do usuário, ex.: 2026-12-10T15:00:00-03:00. null se não houver.'
    }
  }
};

async function transcribe(audio: File): Promise<string> {
  const url = Deno.env.get('TRANSCRIBE_URL');
  const key = Deno.env.get('TRANSCRIBE_API_KEY');
  if (!url || !key) throw new HttpError(501, 'A transcrição de voz ainda não foi configurada no servidor.', 'transcricao_config');
  const form = new FormData();
  form.append('file', audio, audio.name || 'audio.webm');
  form.append('model', env('TRANSCRIBE_MODEL', 'whisper-1'));
  form.append('language', 'pt');
  form.append('response_format', 'json');
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
  if (!r.ok) {
    console.error('transcrição', r.status, await r.text().catch(() => ''));
    throw new HttpError(502, 'Não consegui transcrever o áudio. Tente de novo.', 'transcricao');
  }
  const data = (await r.json()) as { text?: string };
  return (data.text ?? '').trim();
}

Deno.serve(
  handler(async (req) => {
    const ctx = await requireUser(req);
    let text = '';
    let audio: File | null = null;
    if ((req.headers.get('content-type') ?? '').includes('multipart/form-data')) {
      const form = await req.formData();
      const f = form.get('audio');
      if (f instanceof File) audio = f;
    } else {
      const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
      text = typeof body?.text === 'string' ? body.text.trim() : '';
    }
    if (!audio && !text) throw new HttpError(400, 'Envie o áudio.', 'entrada');
    if (audio && audio.size > MAX_AUDIO) throw new HttpError(413, 'O áudio é longo demais (máx. ~2 min).', 'entrada');

    await takeQuota(ctx.admin, ctx.userId, ctx.timezone);
    if (audio) text = await transcribe(audio);
    if (!text) throw new HttpError(422, 'Não ouvi nada no áudio.', 'vazio');

    const out = await askJSON(Out, OUT_SCHEMA, {
      effort: 'low',
      system: `Você transforma notas de voz em português em uma nota ou um compromisso de agenda.
Agora é ${nowText(new Date(), ctx.timezone)}.
É "compromisso" quando há algo marcado para um dia/horário (consulta, reunião, "lembrar de X às Y"). Senão é "nota".
Resolva datas relativas ("amanhã", "quinta", "semana que vem") a partir de agora; "quinta" é a próxima quinta-feira (hoje, se ainda não passou o horário).
Sem horário dito num compromisso: use 09:00. Nunca invente informação que não está no texto.`,
      content: `Transcrição:\n"""${text}"""`
    });

    let when: string | null = null;
    if (out.tipo === 'compromisso' && out.data_hora_iso && !Number.isNaN(Date.parse(out.data_hora_iso))) {
      when = new Date(out.data_hora_iso).toISOString();
    }
    return json({
      transcricao: text,
      tipo: out.tipo, // compromisso sem data entendida: o app pede a data na confirmação
      titulo: out.titulo.trim(),
      conteudo_markdown: out.conteudo_markdown.trim(),
      data_hora_iso: when
    });
  })
);
