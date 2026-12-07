# Gerar um APK do Loopy (TWA com Bubblewrap)

O Loopy é um PWA. Você pode instalar pelo Chrome com **⋮ → Instalar app**, e isso basta para uso pessoal.

Se você quiser um `.apk` (para instalar por arquivo, ou para publicar na Play Store), use uma **Trusted Web Activity**: um app Android mínimo que abre o site em tela cheia, usando o Chrome do aparelho.

## Pré-requisitos

- O app publicado em **HTTPS** com domínio próprio ou da Vercel/Netlify. Exemplo: `https://loopy.vercel.app`.
- Node 18 ou mais novo.
- JDK 17. O Bubblewrap oferece baixar o JDK e o Android SDK sozinho na primeira execução.

## Passo a passo

```bash
npm i -g @bubblewrap/cli
mkdir loopy-apk && cd loopy-apk
bubblewrap init --manifest https://SEU-DOMINIO/manifest.webmanifest
```

Responda às perguntas:

- **Application ID:** por exemplo `app.loopy.twa`.
- **Display mode:** `standalone`.
- **Status bar color:** `#0B0B0C`.
- **Signing key:** deixe o Bubblewrap criar uma (`android.keystore`) e **guarde a senha**. Sem ela você não consegue atualizar o app depois.

Depois gere o APK:

```bash
bubblewrap build
```

O build gera `app-release-signed.apk` (para instalar direto) e `app-release-bundle.aab` (para a Play Store).

## Tirar a barra do navegador (Digital Asset Links)

Sem este passo, o app abre com uma barrinha de URL no topo.

1. Pegue a impressão SHA-256 da chave:

   ```bash
   keytool -list -v -keystore android.keystore -alias android
   ```

   Se você usar a Play Store, a impressão certa é a da **App signing key**, em **Play Console → Configuração → Integridade do app**.

2. Crie `public/.well-known/assetlinks.json` no projeto:

   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "app.loopy.twa",
       "sha256_cert_fingerprints": ["AA:BB:CC:..."]
     }
   }]
   ```

3. Publique o site de novo e confira que `https://SEU-DOMINIO/.well-known/assetlinks.json` abre.

## Instalar no celular

Copie o `.apk` para o aparelho e abra o arquivo. Talvez seja preciso permitir **Instalar apps desconhecidos**.

Também dá para instalar pelo computador com `adb install app-release-signed.apk`.

## O que muda (e o que não muda)

- **Push, offline, câmera e atalhos do ícone:** funcionam igual, porque é o mesmo PWA rodando no Chrome.
- **Atualizações do app:** chegam pelo site, sem precisar gerar um APK novo. Só gere outro APK se mudar o ícone, o nome ou o domínio.
- **Health Connect (passos) e widget na tela inicial:** continuam fora do alcance. Uma TWA não acessa APIs nativas. Para isso seria preciso um app nativo ou um wrapper como o Capacitor, com plugin próprio.
