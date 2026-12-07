// Fonte única do seed: usada por src/db/seed.ts (Dexie, primeiro uso offline)
// e por scripts/gen-seed-sql.mjs (gera supabase/seed.sql).
// IDs fixos para que o seed local e o do servidor sejam as mesmas linhas.
// Valores por 100 g aproximados a partir da TACO (Unicamp, 4ª ed.); itens
// fora da TACO (ex.: whey, tilápia, macarrão cozido) usam referência USDA.
// MET: Compendium of Physical Activities (Ainsworth et al., 2011).
// Este arquivo não pode ter imports (é lido direto pelo Node com type stripping).

export interface SeedFood {
  id: string;
  name: string;
  kcalPer100: number;
  proteinPer100: number;
  carbPer100: number;
  fatPer100: number;
  portionName?: string;
  portionGrams?: number;
}

export interface SeedExercise {
  id: string;
  name: string;
  category: 'cardio' | 'forca' | 'esporte' | 'outro';
  met: number;
}

const fid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const eid = (n: number) => `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`;

type F = [string, number, number, number, number, string?, number?];
const FOODS: F[] = [
  // nome, kcal, proteína, carboidrato, gordura, porção, gramas da porção
  ['Arroz branco cozido', 128, 2.5, 28.1, 0.2, 'colher de servir', 45],
  ['Arroz integral cozido', 124, 2.6, 25.8, 1.0, 'colher de servir', 45],
  ['Feijão carioca cozido', 76, 4.8, 13.6, 0.5, 'concha', 86],
  ['Feijão preto cozido', 77, 4.5, 14.0, 0.5, 'concha', 86],
  ['Frango, peito grelhado sem pele', 159, 32.0, 0, 2.5, 'filé', 100],
  ['Ovo de galinha cozido', 146, 13.3, 0.6, 9.5, 'unidade', 50],
  ['Pão francês', 300, 8.0, 58.6, 3.1, 'unidade', 50],
  ['Banana prata', 98, 1.3, 26.0, 0.1, 'unidade', 70],
  ['Cuscuz de milho cozido', 113, 2.2, 25.3, 0.7, 'porção', 100],
  ['Tapioca (goma hidratada)', 240, 0.0, 59.0, 0.0, 'unidade', 50],
  ['Carne moída (patinho) refogada', 219, 35.9, 0, 7.3, 'porção', 100],
  ['Batata-doce cozida', 77, 0.6, 18.4, 0.1, 'porção', 100],
  ['Aveia em flocos', 394, 13.9, 66.6, 8.5, 'colher de sopa', 15],
  ['Leite de vaca integral', 61, 3.0, 4.7, 3.3, 'copo (200 ml)', 200],
  ['Café coado sem açúcar', 9, 0.7, 1.5, 0.1, 'xícara', 50],
  ['Maçã', 56, 0.3, 15.2, 0.0, 'unidade', 130],
  ['Mamão papaia', 40, 0.5, 10.4, 0.1, 'fatia', 100],
  ['Laranja pera', 37, 1.0, 8.9, 0.1, 'unidade', 140],
  ['Batata inglesa cozida', 52, 1.2, 11.9, 0.0, 'porção', 100],
  ['Macarrão cozido', 131, 5.0, 25.0, 1.1, 'pegador', 110],
  ['Mandioca cozida', 125, 0.6, 30.1, 0.3, 'porção', 100],
  ['Farinha de mandioca torrada', 365, 1.2, 89.2, 0.3, 'colher de sopa', 16],
  ['Carne bovina, alcatra grelhada', 241, 31.9, 0, 11.6, 'bife', 100],
  ['Peixe, filé de tilápia grelhado', 128, 26.2, 0, 2.7, 'filé', 100],
  ['Queijo minas frescal', 264, 17.4, 3.2, 20.2, 'fatia', 30],
  ['Queijo muçarela', 330, 22.6, 3.0, 25.2, 'fatia', 20],
  ['Presunto cozido', 94, 14.3, 2.1, 2.7, 'fatia', 15],
  ['Iogurte natural integral', 51, 4.1, 1.9, 3.0, 'pote', 170],
  ['Requeijão cremoso', 257, 9.6, 2.4, 23.4, 'colher de sopa', 30],
  ['Manteiga com sal', 726, 0.4, 0.1, 82.4, 'ponta de faca', 5],
  ['Azeite de oliva', 884, 0, 0, 100, 'colher de sopa', 13],
  ['Pão de forma integral', 253, 9.4, 49.9, 3.7, 'fatia', 25],
  ['Alface crespa', 11, 1.3, 1.7, 0.2, 'prato', 50],
  ['Tomate', 15, 1.1, 3.1, 0.2, 'unidade', 100],
  ['Cenoura crua', 34, 1.3, 7.7, 0.2, 'unidade', 70],
  ['Brócolis cozido', 25, 2.1, 4.4, 0.5, 'porção', 60],
  ['Abacate', 96, 1.2, 6.0, 8.4, 'porção', 100],
  ['Pasta de amendoim', 588, 25.0, 20.0, 50.0, 'colher de sopa', 15],
  ['Whey protein (genérico)', 400, 80.0, 8.0, 6.0, 'scoop', 30],
  ['Açúcar refinado', 387, 0.3, 99.5, 0, 'colher de chá', 5]
];

export const SEED_FOODS: SeedFood[] = FOODS.map(([name, kcal, p, c, f, portionName, portionGrams], i) => ({
  id: fid(i + 1),
  name,
  kcalPer100: kcal,
  proteinPer100: p,
  carbPer100: c,
  fatPer100: f,
  ...(portionName ? { portionName, portionGrams } : {})
}));

type E = [string, SeedExercise['category'], number];
const EXERCISES: E[] = [
  ['Caminhada (5 km/h)', 'cardio', 3.5],
  ['Caminhada rápida (6,4 km/h)', 'cardio', 5.0],
  ['Caminhada na esteira inclinada', 'cardio', 6.0],
  ['Corrida (8 km/h)', 'cardio', 8.3],
  ['Corrida (10 km/h)', 'cardio', 9.8],
  ['Corrida (12 km/h)', 'cardio', 11.8],
  ['Bicicleta leve', 'cardio', 4.0],
  ['Bicicleta moderada', 'cardio', 7.5],
  ['Bicicleta intensa', 'cardio', 10.0],
  ['Bicicleta ergométrica moderada', 'cardio', 6.8],
  ['Spinning', 'cardio', 8.5],
  ['Elíptico', 'cardio', 5.0],
  ['Simulador de escada', 'cardio', 9.0],
  ['Pular corda', 'cardio', 11.0],
  ['Remo ergométrico moderado', 'cardio', 7.0],
  ['Natação moderada', 'cardio', 5.8],
  ['Hidroginástica', 'cardio', 5.5],
  ['Dança aeróbica / zumba', 'cardio', 6.5],
  ['HIIT', 'cardio', 8.0],
  ['Musculação leve', 'forca', 3.5],
  ['Musculação moderada', 'forca', 5.0],
  ['Musculação intensa', 'forca', 6.0],
  ['Calistenia moderada', 'forca', 3.8],
  ['Calistenia intensa', 'forca', 8.0],
  ['CrossFit / circuito intenso', 'forca', 8.0],
  ['Treino funcional', 'forca', 6.0],
  ['Pilates', 'forca', 3.0],
  ['Yoga', 'outro', 2.5],
  ['Alongamento', 'outro', 2.3],
  ['Futebol', 'esporte', 7.0],
  ['Futsal', 'esporte', 8.0],
  ['Vôlei recreativo', 'esporte', 4.0],
  ['Vôlei de praia', 'esporte', 8.0],
  ['Basquete', 'esporte', 6.5],
  ['Tênis', 'esporte', 7.3],
  ['Beach tennis', 'esporte', 6.0],
  ['Jiu-jitsu / judô', 'esporte', 10.3],
  ['Muay thai', 'esporte', 7.8],
  ['Boxe (saco)', 'esporte', 5.5],
  ['Skate', 'esporte', 5.0],
  ['Surfe', 'esporte', 3.0],
  ['Subir escadas', 'outro', 4.0],
  ['Faxina pesada', 'outro', 3.5],
  ['Jardinagem', 'outro', 3.8]
];

export const SEED_EXERCISES: SeedExercise[] = EXERCISES.map(([name, category, met], i) => ({
  id: eid(i + 1),
  name,
  category,
  met
}));
