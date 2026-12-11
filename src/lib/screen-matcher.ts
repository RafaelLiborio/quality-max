import type { FlatErpScreen } from "@/data/erp-navigation";
import { richTextToPlainText } from "./rich-text";

export interface DetectScreenInput {
  title?: string | null;
  description?: string | null;
  tags?: string[] | null;
}

const TRANSVERSAL_TITLE_GUARD =
  /^(padronizacao de (telas|modal)|abas das telas|atualizac(ao|oes) (do|da|das|minor)|atualiza @|testes e pre-push|gerentemax estudio|sidebar:|select:|filtros continuam|varredura de scroll|remover scroll horizontal|migrar consultas de core|zerar os achados de qualidade das telas|apps mobile:|apps max frota .* e max carga|\[web\] campo numerico|\[preferencias\]|\[relatorios\].*control panel|\[cotacoes\])/;

const SCREEN_ALIASES: Record<string, string[]> = {
  "/cadastros/tipo-local": ["tipo de local", "tipos de local"],
  "/cadastros/veiculo-tipo": ["tipo de veiculo", "tipos de veiculo"],
  "/cadastros/veiculo-tipo-sub": ["subtipo de veiculo", "subtipos de veiculo"],
  "/cadastros/documento-tipo": ["tipo de documento", "tipos de documento"],
  "/cadastros/produto-grupo": ["grupo de produto", "grupos de produto"],
  "/cadastros/produto-subgrupo": ["subgrupo de produto", "subgrupos de produto"],
  "/comercial/dashboards/comercial": ["dashboard comercial"],
  "/comercial/pedidos": ["pedido", "pedidos", "cadastro de pedido"],
  "/logistica/carga": ["carga", "cargas", "lista de cargas", "editar carga"],
  "/cadastros/frete": ["frete", "fretes", "ordem de carregamento"],
  "/cadastros/acerto-viagem": [
    "acerto de viagem",
    "acertos de viagem",
    "acerto de viagens",
    "acerto e frete",
  ],
  "/cadastros/usuario": [
    "usuario",
    "usuarios",
    "editar usuario",
    "ficha do usuario",
    "perfil de usuario",
  ],
  "/configuracoes/permissoes": ["permissao", "permissoes"],
  "/configuracoes/geral": [
    "configuracoes gerais",
    "configuracoes do sistema",
    "configuracoes",
  ],
  "/cadastros/tabela-classificacao-umidade": [
    "tabela de umidade",
    "tela de umidade",
    "umidade",
  ],
  "/cadastros/cadastro-motorista": [
    "solicitacao de cadastro",
    "solicitacao cadastro motorista",
    "cadastro do motorista",
    "cadastro por link",
  ],
  "/cadastros/veiculo": [
    "veiculo de carga",
    "veiculos de carga",
    "veiculo",
    "veiculos",
  ],
  "/cadastros/veiculo-conjunto": [
    "conjunto de veiculo",
    "conjuntos veiculares",
    "conjunto veicular",
  ],
  "/cadastros/anexo-tipo-descricao": ["tipo de anexo", "tipos de anexo"],
  "/cadastros/tipo-detalhe-item-carga": [
    "tipo de detalhe do item de carga",
    "tipo de detalhe",
  ],
  "/cadastros/tipo-item-carga": ["tipo de item de carga", "tipo de item"],
  "/cadastros/tipo-evento-carga": [
    "tipo de evento de carga",
    "tipo de evento",
  ],
  "/cadastros/tipo-rateio-despesa": [
    "tipo de rateio de despesa",
    "tipo de rateio",
  ],
  "/cadastros/status-custo-carga": [
    "status de custo de carga",
    "status custo carga",
  ],
  "/cadastros/status-carga": ["status da carga"],
  "/cadastros/tipo-carga": ["tipo de carga", "tipos de carga"],
  "/cadastros/pedido-status": ["status de pedido", "status do pedido"],
  "/cadastros/pedido-status-carregamento": [
    "status de carregamento de pedido",
    "status de carregamento",
  ],
  "/cadastros/pedido-custo-tipo": ["tipo de custo", "tipos de custo"],
  "/cadastros/tipo-pedido": ["tipo de pedido", "tipos de pedido"],
  "/cadastros/modalidade-frete": [
    "modalidade de frete",
    "modalidades de frete",
  ],
  "/cadastros/forma-pagamento": ["forma de pagamento", "formas de pagamento"],
  "/cadastros/unidade-medida": ["unidade de medida", "unidades de medida"],
  "/cadastros/empresa-segmento": [
    "segmento de empresa",
    "segmentos de empresa",
  ],
  "/cadastros/veiculo-tipo-combustivel": [
    "tipo de combustivel",
    "tipos de combustivel",
  ],
  "/cadastros/veiculo-tipo-eixo": ["tipo de eixo", "tipos de eixo"],
  "/cadastros/veiculo-tipo-reboque": [
    "tipo de reboque",
    "tipos de reboque",
  ],
  "/cadastros/tipo-ocorrencia": ["tipo de ocorrencia", "tipos de ocorrencia"],
  "/cadastros/pessoa": ["pessoa", "pessoas"],
  "/cadastros/empresa": ["empresa", "empresas"],
  "/cadastros/local": ["local", "locais", "novo local"],
  "/cadastros/rota": ["rota", "rotas"],
  "/fluxos": ["fluxo", "fluxos"],
  "/configuracoes/impressao": [
    "parametro de impressao",
    "parametros de impressao",
  ],
  "/logistica/dashboards/ranking": [
    "ranking de frota",
    "configuracao do ranking de frota",
  ],
  "/perfil": ["minha conta"],
};

const GENERIC_LABELS = new Set([
  "tipo",
  "subtipo",
  "status",
  "geral",
  "grupo",
  "subgrupo",
  "inicio",
  "comercial",
  "configuracao",
  "colunas",
  "chat",
  "servico",
  "troca",
  "ranking",
  "manutencao",
  "disponibilidade",
  "produtividade",
  "monitoramento",
]);

function normalizeText(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  const regex = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegExp(phrase)}(?:$|[^a-z0-9])`,
    "i"
  );
  return regex.test(haystack);
}

interface AliasEntry {
  alias: string;
  screen: FlatErpScreen;
  curated: boolean;
}

function buildAliasEntries(screens: FlatErpScreen[]): AliasEntry[] {
  const entries: AliasEntry[] = [];
  const seen = new Set<string>();

  const pushAlias = (
    aliasRaw: string,
    screen: FlatErpScreen,
    curated: boolean
  ) => {
    const alias = normalizeText(aliasRaw);
    if (alias.length < 4) return;
    const key = `${alias}::${screen.screenKey}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ alias, screen, curated });
  };

  for (const screen of screens) {
    const curatedList = SCREEN_ALIASES[screen.screenKey] ?? [];
    for (const a of curatedList) {
      pushAlias(a, screen, true);
    }

    const normLabel = normalizeText(screen.label);
    if (normLabel && !GENERIC_LABELS.has(normLabel)) {
      pushAlias(normLabel, screen, false);

      if (normLabel.length >= 5 && normLabel.endsWith("s")) {
        const singular = normLabel.slice(0, -1);
        if (!GENERIC_LABELS.has(singular)) {
          pushAlias(singular, screen, false);
        }
      }

      if (normLabel.includes(" ") && normLabel.length >= 7) {
        const compact = normLabel.replace(/\s+/g, "");
        if (compact.length >= 7) {
          pushAlias(compact, screen, false);
        }
      }
    }

    if (!screen.screenKey.startsWith("/custom/")) {
      const lastSeg = screen.screenKey.split("/").filter(Boolean).pop() || "";
      const hyphenWords = normalizeText(lastSeg.replace(/-/g, " "));
      if (
        hyphenWords.includes(" ") &&
        !GENERIC_LABELS.has(hyphenWords) &&
        hyphenWords.length >= 5
      ) {
        pushAlias(hyphenWords, screen, false);
      }
    }
  }

  // Prioriza aliases mais longos e específicos; em empate, aliases curados têm preferência
  entries.sort((a, b) => {
    if (b.alias.length !== a.alias.length) {
      return b.alias.length - a.alias.length;
    }
    if (a.curated !== b.curated) {
      return a.curated ? -1 : 1;
    }
    return 0;
  });

  return entries;
}

function matchBestAlias(
  text: string,
  entries: AliasEntry[],
  mode: "exact" | "phrase"
): FlatErpScreen | null {
  if (!text) return null;
  if (mode === "exact") {
    for (const e of entries) {
      if (e.alias === text) return e.screen;
    }
  }
  for (const e of entries) {
    if (containsWholePhrase(text, e.alias)) return e.screen;
  }
  return null;
}

function extractModuleLine(description: string): string {
  const head = (description || "").slice(0, 320);
  const match = head.match(
    /(?:^|\n)\s*M[oó]dulo\s*:?\s*([^\n]+(?:\n[^\n]{1,100})?)/i
  );
  if (!match?.[1]) return "";
  return normalizeText(match[1].replace(/\n/g, " "));
}

export function detectScreenForCard(
  input: DetectScreenInput,
  screens: FlatErpScreen[]
): FlatErpScreen | null {
  if (!screens || screens.length === 0) return null;

  const rawTitle = (input.title || "").trim();
  const rawDesc = richTextToPlainText(input.description);
  const normTitle = normalizeText(rawTitle);

  if (!normTitle && !rawDesc) return null;
  if (normTitle && TRANSVERSAL_TITLE_GUARD.test(normTitle)) {
    return null;
  }

  // Camada 1: Rota exata (screenKey) no título ou início da descrição
  const routeSearchText = `${rawTitle}\n${rawDesc.slice(0, 700)}`.toLowerCase();
  const routeScreens = screens
    .filter(
      (s) =>
        s.screenKey &&
        s.screenKey !== "/inicio" &&
        !s.screenKey.startsWith("/custom/")
    )
    .sort((a, b) => b.screenKey.length - a.screenKey.length);

  for (const screen of routeScreens) {
    const keyLower = screen.screenKey.toLowerCase();
    const routeRegex = new RegExp(
      `${escapeRegExp(keyLower)}(?![a-z0-9-])`,
      "i"
    );
    if (routeRegex.test(routeSearchText)) {
      return screen;
    }
  }

  const aliasEntries = buildAliasEntries(screens);

  // Camada 2: Tag entre colchetes no início do título ([PERMISSÕES], [PEDIDO], etc.)
  const bracketMatch = rawTitle.match(/^\[([^\]]+)\]/);
  if (bracketMatch?.[1]) {
    const bracketNorm = normalizeText(bracketMatch[1]);
    const hit = matchBestAlias(bracketNorm, aliasEntries, "exact");
    if (hit) return hit;
  }

  // Camada 3: Prefixo antes de ':' no título ou título curto exato
  const colonMatch = rawTitle.match(/^([^:]{2,60}):/);
  if (colonMatch?.[1]) {
    const prefixNorm = normalizeText(colonMatch[1])
      .replace(/^\[[^\]]+\]\s*/, "")
      .replace(/^(app|tela)\s+/, "")
      .trim();
    const hit = matchBestAlias(prefixNorm, aliasEntries, "exact");
    if (hit) return hit;
  } else if (normTitle.length <= 40) {
    const cleanShort = normTitle.replace(/^(app|tela)\s+/, "").trim();
    const hit = matchBestAlias(cleanShort, aliasEntries, "exact");
    if (hit) return hit;
  }

  // Camada 4: Frase inteira no título ou linha "Módulo:" nos primeiros caracteres da descrição
  if (normTitle) {
    const titleHit = matchBestAlias(normTitle, aliasEntries, "phrase");
    if (titleHit) return titleHit;
  }

  const moduleLine = extractModuleLine(rawDesc);
  if (moduleLine) {
    const moduleHit = matchBestAlias(moduleLine, aliasEntries, "phrase");
    if (moduleHit) return moduleHit;
  }

  return null;
}
