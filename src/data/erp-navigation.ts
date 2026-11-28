export type ErpIconName =
  | "home"
  | "star"
  | "layout-dashboard"
  | "book-open"
  | "box"
  | "clipboard-list"
  | "truck"
  | "banknote"
  | "square-kanban"
  | "wrench"
  | "shopping-cart"
  | "target"
  | "file-pen-line"
  | "map-pinned"
  | "boxes"
  | "trophy"
  | "trending-up"
  | "gauge"
  | "hand-coins"
  | "users"
  | "shield-check"
  | "package"
  | "layers"
  | "building-2"
  | "tag"
  | "settings"
  | "file-text"
  | "wheat"
  | "route"
  | "map-pin"
  | "split"
  | "car"
  | "fuel"
  | "folder-tree"
  | "wallet"
  | "message-circle"
  | "store"
  | "hourglass";

export interface ErpNavScreen {
  kind: "screen";
  id: string;
  label: string;
  screenKey: string;
  icon: ErpIconName;
  section?: string;
}

export interface ErpNavGroup {
  kind: "group";
  id: string;
  label: string;
  icon: ErpIconName;
  section?: string;
  count?: number;
  children: ErpNavNode[];
}

export type ErpNavNode = ErpNavScreen | ErpNavGroup;

export interface ErpRailModule {
  id: string;
  label: string;
  icon: ErpIconName;
  dividerBefore?: boolean;
  isHome?: boolean;
  isShortcuts?: boolean;
  isEmptyModule?: boolean;
  emptyMessage?: string;
  children: ErpNavNode[];
}

export interface FlatErpScreen {
  screenKey: string;
  label: string;
  moduleName: string;
  breadcrumb: string[];
  icon: ErpIconName;
}

const DASHBOARD_COMERCIAL: ErpNavNode[] = [
  {
    kind: "screen",
    id: "dash-comercial-comercial",
    label: "Comercial",
    screenKey: "/comercial/dashboards/comercial",
    icon: "shopping-cart",
  },
  {
    kind: "screen",
    id: "dash-comercial-gerencial",
    label: "Dashboard gerencial",
    screenKey: "/comercial/dashboards/gerencial",
    icon: "target",
  },
  {
    kind: "screen",
    id: "dash-comercial-pedidos",
    label: "Pedidos",
    screenKey: "/comercial/dashboards/pedidos",
    icon: "file-pen-line",
  },
];

const DASHBOARD_LOGISTICA: ErpNavNode[] = [
  {
    kind: "screen",
    id: "dash-logistica-monitoramento",
    label: "Monitoramento",
    screenKey: "/logistica/dashboards/monitoramento",
    icon: "map-pinned",
  },
  {
    kind: "screen",
    id: "dash-logistica-gerencial",
    label: "Dashboard gerencial",
    screenKey: "/logistica/dashboards/gerencial",
    icon: "boxes",
  },
];

const DASHBOARD_FROTA: ErpNavNode[] = [
  {
    kind: "screen",
    id: "dash-frota-geral",
    label: "Geral",
    screenKey: "/logistica/dashboards/geral",
    icon: "layout-dashboard",
  },
  {
    kind: "screen",
    id: "dash-frota-ranking",
    label: "Ranking",
    screenKey: "/logistica/dashboards/ranking",
    icon: "trophy",
  },
  {
    kind: "screen",
    id: "dash-frota-manutencao",
    label: "Manutenção",
    screenKey: "/logistica/dashboards/manutencao",
    icon: "wrench",
  },
  {
    kind: "screen",
    id: "dash-frota-produtividade",
    label: "Produtividade",
    screenKey: "/logistica/dashboards/produtivo",
    icon: "trending-up",
  },
  {
    kind: "screen",
    id: "dash-frota-disponibilidade",
    label: "Disponibilidade",
    screenKey: "/logistica/dashboards/disponibilidade",
    icon: "gauge",
  },
];

const DASHBOARD_FINANCEIRO: ErpNavNode[] = [
  {
    kind: "screen",
    id: "dash-fin-fluxo-caixa",
    label: "Fluxo de Caixa",
    screenKey: "/financeiro/dashboards/fluxo-caixa",
    icon: "banknote",
  },
  {
    kind: "screen",
    id: "dash-fin-pagamento-frete",
    label: "Pagamento de frete",
    screenKey: "/logistica/dashboards/pagamentos-frete",
    icon: "banknote",
  },
  {
    kind: "screen",
    id: "dash-fin-gerencial",
    label: "Dashboard gerencial",
    screenKey: "/financeiro/dashboards/gerencial",
    icon: "hand-coins",
  },
];

const CADASTRO_UTIL_CHILDREN: ErpNavNode[] = [
  // Seção: Usuários
  {
    kind: "screen",
    id: "cad-util-usuario",
    label: "Usuário",
    screenKey: "/cadastros/usuario",
    icon: "users",
    section: "Usuários",
  },
  {
    kind: "screen",
    id: "cad-util-nivel",
    label: "Nível",
    screenKey: "/cadastros/usuario-nivel",
    icon: "shield-check",
    section: "Usuários",
  },
  {
    kind: "screen",
    id: "cad-util-pessoa",
    label: "Pessoa",
    screenKey: "/cadastros/pessoa",
    icon: "users",
    section: "Usuários",
  },
  // Seção: Produtos
  {
    kind: "screen",
    id: "cad-util-produto",
    label: "Produto",
    screenKey: "/cadastros/produto",
    icon: "package",
    section: "Produtos",
  },
  {
    kind: "screen",
    id: "cad-util-grupo",
    label: "Grupo",
    screenKey: "/cadastros/produto-grupo",
    icon: "layers",
    section: "Produtos",
  },
  {
    kind: "screen",
    id: "cad-util-subgrupo",
    label: "Subgrupo",
    screenKey: "/cadastros/produto-subgrupo",
    icon: "layers",
    section: "Produtos",
  },
  {
    kind: "screen",
    id: "cad-util-unidade-medida",
    label: "Unidades de medida",
    screenKey: "/cadastros/unidade-medida",
    icon: "package",
    section: "Produtos",
  },
  // Seção: Documentos
  {
    kind: "screen",
    id: "cad-util-documento-tipo",
    label: "Tipo",
    screenKey: "/cadastros/documento-tipo",
    icon: "book-open",
    section: "Documentos",
  },
  // Seção: Empresas
  {
    kind: "screen",
    id: "cad-util-empresa",
    label: "Empresa",
    screenKey: "/cadastros/empresa",
    icon: "building-2",
    section: "Empresas",
  },
  {
    kind: "screen",
    id: "cad-util-empresa-segmento",
    label: "Segmento",
    screenKey: "/cadastros/empresa-segmento",
    icon: "tag",
    section: "Empresas",
  },
  // Submenu: Checklist (6 itens)
  {
    kind: "group",
    id: "cad-util-checklist-group",
    label: "Checklist",
    icon: "clipboard-list",
    count: 6,
    children: [
      {
        kind: "screen",
        id: "cad-util-checklist",
        label: "Checklist",
        screenKey: "/cadastros/checklist",
        icon: "book-open",
      },
      {
        kind: "screen",
        id: "cad-util-checklist-lancamento",
        label: "CheckList (Lançamento)",
        screenKey: "/cadastros/checklist-lancamento",
        icon: "book-open",
      },
      {
        kind: "screen",
        id: "cad-util-checklist-grupos-pergunta",
        label: "Grupos de pergunta",
        screenKey: "/cadastros/checklist-pergunta-grupo",
        icon: "layers",
      },
      {
        kind: "screen",
        id: "cad-util-checklist-tipos-assinatura",
        label: "Tipos de assinatura",
        screenKey: "/cadastros/checklist-util-assinatura",
        icon: "book-open",
      },
      {
        kind: "screen",
        id: "cad-util-checklist-atributos",
        label: "Atributos",
        screenKey: "/cadastros/checklist-util-atributo",
        icon: "book-open",
      },
      {
        kind: "screen",
        id: "cad-util-checklist-status",
        label: "Status de checklist",
        screenKey: "/cadastros/checklist-util-status",
        icon: "clipboard-list",
      },
    ],
  },
  // Demais itens diretos de Útil (21 itens)
  {
    kind: "screen",
    id: "cad-util-tipos-pedido",
    label: "Tipos de pedido",
    screenKey: "/cadastros/tipo-pedido",
    icon: "clipboard-list",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-assinatura-pedido",
    label: "Tipo de Assinatura",
    screenKey: "/cadastros/tipo-assinatura-pedido",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-status-assinatura",
    label: "Status de assinatura",
    screenKey: "/cadastros/pedido-assinatura-status",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-custo",
    label: "Tipo de custo",
    screenKey: "/cadastros/pedido-custo-tipo",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-status-carregamento",
    label: "Status de carregamento",
    screenKey: "/cadastros/pedido-status-carregamento",
    icon: "truck",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-calculo",
    label: "Tipo de cálculo",
    screenKey: "/cadastros/pedido-tipo-calculo",
    icon: "banknote",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-obrigacao",
    label: "Tipo de obrigação",
    screenKey: "/cadastros/pedido-tipo-obrigacao",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-classificacao",
    label: "Tipo de classificação",
    screenKey: "/cadastros/tipo-classificacao",
    icon: "package",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-faturamento",
    label: "Tipo de Faturamento",
    screenKey: "/cadastros/tipo-faturamento-pedido",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-tabela-umidade",
    label: "Tabela de umidade",
    screenKey: "/cadastros/tabela-classificacao-umidade",
    icon: "package",
  },
  {
    kind: "screen",
    id: "cad-util-parametros-impressao",
    label: "Parâmetros de Impressão",
    screenKey: "/configuracoes/impressao",
    icon: "settings",
  },
  {
    kind: "screen",
    id: "cad-util-status-pedido",
    label: "Status de pedido",
    screenKey: "/cadastros/pedido-status",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-operacoes-fiscais",
    label: "Operações fiscais",
    screenKey: "/cadastros/operacao-fiscal",
    icon: "file-text",
  },
  {
    kind: "screen",
    id: "cad-util-safra",
    label: "Safra",
    screenKey: "/cadastros/safra",
    icon: "wheat",
  },
  {
    kind: "screen",
    id: "cad-util-classificacao-produto",
    label: "Classificação por Produto",
    screenKey: "/cadastros/classificacao-produto",
    icon: "package",
  },
  {
    kind: "screen",
    id: "cad-util-regiao",
    label: "Região",
    screenKey: "/cadastros/pessoa-endereco-regiao",
    icon: "users",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-comercio",
    label: "Tipo de comércio",
    screenKey: "/cadastros/pessoa-tipo-comercio",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-util-profissao",
    label: "Profissão",
    screenKey: "/cadastros/pessoa-profissao",
    icon: "users",
  },
  {
    kind: "screen",
    id: "cad-util-grupo-financeiro",
    label: "Grupo financeiro",
    screenKey: "/cadastros/pessoa-grupo-financeiro",
    icon: "layers",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-pessoa",
    label: "Tipo de pessoa",
    screenKey: "/cadastros/pessoa-tipo",
    icon: "users",
  },
  {
    kind: "screen",
    id: "cad-util-tipo-ocorrencia",
    label: "Tipo de Ocorrência",
    screenKey: "/cadastros/tipo-ocorrencia",
    icon: "book-open",
  },
];

const CADASTRO_COMERCIAL_CHILDREN: ErpNavNode[] = [
  {
    kind: "screen",
    id: "cad-comercial-contrato",
    label: "Contrato",
    screenKey: "/cadastros/contrato",
    icon: "book-open",
  },
];

const CADASTRO_LOGISTICA_CHILDREN: ErpNavNode[] = [
  {
    kind: "screen",
    id: "cad-log-rota",
    label: "Rota",
    screenKey: "/cadastros/rota",
    icon: "route",
  },
  // Seção: Local
  {
    kind: "screen",
    id: "cad-log-local",
    label: "Local",
    screenKey: "/cadastros/local",
    icon: "map-pin",
    section: "Local",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-local",
    label: "Tipo",
    screenKey: "/cadastros/tipo-local",
    icon: "map-pin",
    section: "Local",
  },
  // Seção: Movimentação
  {
    kind: "screen",
    id: "cad-log-grupo-status",
    label: "Grupo de Status",
    screenKey: "/cadastros/grupo-status",
    icon: "layers",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-status",
    label: "Status",
    screenKey: "/cadastros/status-movimentacao",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-detalhe",
    label: "Tipo de detalhe",
    screenKey: "/cadastros/tipo-detalhe-item-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-item",
    label: "Tipo de item",
    screenKey: "/cadastros/tipo-item-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-evento",
    label: "Tipo de evento",
    screenKey: "/cadastros/tipo-evento-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-status-carga",
    label: "Status da Carga",
    screenKey: "/cadastros/status-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-status-custo-carga",
    label: "Status de Custo de Carga",
    screenKey: "/cadastros/status-custo-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-carga",
    label: "Tipo de Carga",
    screenKey: "/cadastros/tipo-carga",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-solicitacao-motorista",
    label: "Solicitação cadastro motorista",
    screenKey: "/cadastros/cadastro-motorista",
    icon: "book-open",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipo-rateio",
    label: "Tipo de rateio",
    screenKey: "/cadastros/tipo-rateio-despesa",
    icon: "split",
    section: "Movimentação",
  },
  {
    kind: "screen",
    id: "cad-log-tipos-anexo",
    label: "Tipos de Anexo",
    screenKey: "/cadastros/anexo-tipo-descricao",
    icon: "book-open",
    section: "Movimentação",
  },
];

const CADASTRO_FROTA_CHILDREN: ErpNavNode[] = [
  // Seção: Veículos
  {
    kind: "screen",
    id: "cad-frota-veiculos-carga",
    label: "Veículos de Carga",
    screenKey: "/cadastros/veiculo",
    icon: "car",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-veiculo-tipo",
    label: "Tipo",
    screenKey: "/cadastros/veiculo-tipo",
    icon: "book-open",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-veiculo-subtipo",
    label: "Subtipo",
    screenKey: "/cadastros/veiculo-tipo-sub",
    icon: "book-open",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-tipo-combustivel",
    label: "Tipo de Combustível",
    screenKey: "/cadastros/veiculo-tipo-combustivel",
    icon: "fuel",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-tipo-eixo",
    label: "Tipo de Eixo",
    screenKey: "/cadastros/veiculo-tipo-eixo",
    icon: "book-open",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-tipo-reboque",
    label: "Tipo de Reboque",
    screenKey: "/cadastros/veiculo-tipo-reboque",
    icon: "book-open",
    section: "Veículos",
  },
  {
    kind: "screen",
    id: "cad-frota-conjuntos-veiculares",
    label: "Conjuntos veiculares",
    screenKey: "/cadastros/veiculo-conjunto",
    icon: "car",
    section: "Veículos",
  },
  // Seção: Manutenção
  {
    kind: "screen",
    id: "cad-frota-servico",
    label: "Serviço",
    screenKey: "/cadastros/servico",
    icon: "wrench",
    section: "Manutenção",
  },
  {
    kind: "screen",
    id: "cad-frota-tipo-servico",
    label: "Tipo de Serviço",
    screenKey: "/cadastros/servico-tipo",
    icon: "wrench",
    section: "Manutenção",
  },
  {
    kind: "screen",
    id: "cad-frota-troca",
    label: "Troca",
    screenKey: "/cadastros/troca",
    icon: "wrench",
    section: "Manutenção",
  },
  {
    kind: "screen",
    id: "cad-frota-modelos-troca",
    label: "Modelos de Troca",
    screenKey: "/cadastros/troca-modelo",
    icon: "wrench",
    section: "Manutenção",
  },
  // Seção: Gerencial
  {
    kind: "screen",
    id: "cad-frota-modelos-previsao",
    label: "Modelos de Previsão",
    screenKey: "/cadastros/previsao-modelo",
    icon: "folder-tree",
    section: "Gerencial",
  },
  {
    kind: "screen",
    id: "cad-frota-previsao-faturamento",
    label: "Previsão de Faturamento",
    screenKey: "/cadastros/previsao",
    icon: "book-open",
    section: "Gerencial",
  },
  {
    kind: "screen",
    id: "cad-frota-modalidade-frete",
    label: "Modalidade de Frete",
    screenKey: "/cadastros/modalidade-frete",
    icon: "route",
    section: "Gerencial",
  },
];

const CADASTRO_FINANCEIRO_CHILDREN: ErpNavNode[] = [
  {
    kind: "screen",
    id: "cad-fin-forma-pagamento",
    label: "Forma de Pagamento",
    screenKey: "/cadastros/forma-pagamento",
    icon: "wallet",
  },
  {
    kind: "screen",
    id: "cad-fin-cadastro-conta",
    label: "Cadastro de conta",
    screenKey: "/cadastros/conta",
    icon: "book-open",
  },
  {
    kind: "screen",
    id: "cad-fin-grupo-conta",
    label: "Grupo de conta",
    screenKey: "/cadastros/conta-grupo",
    icon: "layers",
  },
  {
    kind: "screen",
    id: "cad-fin-conexoes-bancarias",
    label: "Conexões bancárias",
    screenKey: "/cadastros/banco-conexao",
    icon: "banknote",
  },
  {
    kind: "screen",
    id: "cad-fin-plano-conta",
    label: "Plano de conta",
    screenKey: "/cadastros/plano-conta",
    icon: "banknote",
  },
];

export const DEFAULT_PINNED_SCREEN_KEYS = [
  "/inicio",
  "/cadastros/frete",
  "/cadastros/acerto-viagem",
  "/cadastros/veiculo",
  "/comercial/pedidos",
];

export const ERP_RAIL_MODULES: ErpRailModule[] = [
  {
    id: "inicio",
    label: "Início",
    icon: "home",
    isHome: true,
    children: [
      {
        kind: "screen",
        id: "inicio-home",
        label: "Início",
        screenKey: "/inicio",
        icon: "home",
      },
    ],
  },
  {
    id: "atalhos",
    label: "Atalhos",
    icon: "star",
    isShortcuts: true,
    children: [],
  },
  {
    id: "dashboards",
    label: "Dashboards",
    icon: "layout-dashboard",
    children: [
      {
        kind: "group",
        id: "dash-group-comercial",
        label: "Comercial",
        icon: "box",
        count: 3,
        children: DASHBOARD_COMERCIAL,
      },
      {
        kind: "group",
        id: "dash-group-logistica",
        label: "Logística",
        icon: "clipboard-list",
        count: 2,
        children: DASHBOARD_LOGISTICA,
      },
      {
        kind: "group",
        id: "dash-group-frota",
        label: "Frota",
        icon: "truck",
        count: 5,
        children: DASHBOARD_FROTA,
      },
      {
        kind: "group",
        id: "dash-group-financeiro",
        label: "Financeiro",
        icon: "banknote",
        count: 3,
        children: DASHBOARD_FINANCEIRO,
      },
    ],
  },
  {
    id: "cadastros",
    label: "Cadastros",
    icon: "book-open",
    children: [
      {
        kind: "group",
        id: "cad-group-util",
        label: "Útil",
        icon: "wrench",
        count: 37,
        children: CADASTRO_UTIL_CHILDREN,
      },
      {
        kind: "group",
        id: "cad-group-comercial",
        label: "Comercial",
        icon: "box",
        count: 1,
        children: CADASTRO_COMERCIAL_CHILDREN,
      },
      {
        kind: "group",
        id: "cad-group-logistica",
        label: "Logística",
        icon: "clipboard-list",
        count: 14,
        children: CADASTRO_LOGISTICA_CHILDREN,
      },
      {
        kind: "group",
        id: "cad-group-frota",
        label: "Frota",
        icon: "truck",
        count: 14,
        children: CADASTRO_FROTA_CHILDREN,
      },
      {
        kind: "group",
        id: "cad-group-financeiro",
        label: "Financeiro",
        icon: "banknote",
        count: 5,
        children: CADASTRO_FINANCEIRO_CHILDREN,
      },
    ],
  },
  {
    id: "comercial",
    label: "Comercial",
    icon: "box",
    dividerBefore: true,
    children: [
      {
        kind: "group",
        id: "mod-comercial-dashboard",
        label: "Dashboard",
        icon: "layout-dashboard",
        count: 3,
        children: DASHBOARD_COMERCIAL,
      },
      {
        kind: "group",
        id: "mod-comercial-cadastro",
        label: "Cadastro",
        icon: "book-open",
        count: 1,
        children: CADASTRO_COMERCIAL_CHILDREN,
      },
      {
        kind: "screen",
        id: "mod-comercial-pedidos",
        label: "Pedidos",
        screenKey: "/comercial/pedidos",
        icon: "file-pen-line",
      },
      {
        kind: "screen",
        id: "mod-comercial-classificacao-produto",
        label: "Classificação do produto",
        screenKey: "/comercial/classificacao-produto",
        icon: "package",
      },
    ],
  },
  {
    id: "logistica",
    label: "Logística",
    icon: "clipboard-list",
    children: [
      {
        kind: "group",
        id: "mod-logistica-dashboard",
        label: "Dashboard",
        icon: "layout-dashboard",
        count: 2,
        children: DASHBOARD_LOGISTICA,
      },
      {
        kind: "group",
        id: "mod-logistica-cadastro",
        label: "Cadastro",
        icon: "book-open",
        count: 14,
        children: CADASTRO_LOGISTICA_CHILDREN,
      },
      {
        kind: "screen",
        id: "mod-logistica-chat",
        label: "Chat",
        screenKey: "/logistica/chat",
        icon: "message-circle",
      },
      {
        kind: "screen",
        id: "mod-logistica-cargas",
        label: "Cargas",
        screenKey: "/logistica/carga",
        icon: "clipboard-list",
      },
    ],
  },
  {
    id: "frota",
    label: "Frota",
    icon: "truck",
    children: [
      {
        kind: "group",
        id: "mod-frota-dashboard",
        label: "Dashboard",
        icon: "layout-dashboard",
        count: 5,
        children: DASHBOARD_FROTA,
      },
      {
        kind: "group",
        id: "mod-frota-cadastro",
        label: "Cadastro",
        icon: "book-open",
        count: 14,
        children: CADASTRO_FROTA_CHILDREN,
      },
      {
        kind: "group",
        id: "mod-frota-acerto-viagens",
        label: "Acerto de viagens",
        icon: "box",
        count: 4,
        children: [
          {
            kind: "screen",
            id: "mod-frota-acerto-viagem",
            label: "Acerto de viagem",
            screenKey: "/cadastros/acerto-viagem",
            icon: "book-open",
          },
          {
            kind: "screen",
            id: "mod-frota-frete",
            label: "Frete",
            screenKey: "/cadastros/frete",
            icon: "truck",
          },
          {
            kind: "screen",
            id: "mod-frota-combustivel",
            label: "Combustível",
            screenKey: "/cadastros/combustivel",
            icon: "fuel",
          },
          {
            kind: "screen",
            id: "mod-frota-adiantamento",
            label: "Adiantamento",
            screenKey: "/cadastros/adiantamento",
            icon: "store",
          },
        ],
      },
    ],
  },
  {
    id: "financeiro",
    label: "Financeiro",
    icon: "banknote",
    children: [
      {
        kind: "group",
        id: "mod-fin-dashboard",
        label: "Dashboard",
        icon: "layout-dashboard",
        count: 3,
        children: DASHBOARD_FINANCEIRO,
      },
      {
        kind: "group",
        id: "mod-fin-cadastro",
        label: "Cadastro",
        icon: "book-open",
        count: 5,
        children: CADASTRO_FINANCEIRO_CHILDREN,
      },
    ],
  },
  {
    id: "fluxos",
    label: "Fluxos",
    icon: "square-kanban",
    children: [
      {
        kind: "screen",
        id: "mod-fluxos-fluxos",
        label: "Fluxos",
        screenKey: "/fluxos",
        icon: "square-kanban",
      },
      {
        kind: "screen",
        id: "mod-fluxos-colunas",
        label: "Colunas",
        screenKey: "/fluxos/colunas",
        icon: "square-kanban",
      },
      {
        kind: "screen",
        id: "mod-fluxos-calendarios",
        label: "Calendários",
        screenKey: "/fluxos/calendarios",
        icon: "square-kanban",
      },
      {
        kind: "screen",
        id: "mod-fluxos-painel-atrasos",
        label: "Painel de atrasos",
        screenKey: "/fluxos/dashboard",
        icon: "hourglass",
      },
      {
        kind: "screen",
        id: "mod-fluxos-configuracao",
        label: "Configuração",
        screenKey: "/fluxos/configuracao",
        icon: "square-kanban",
      },
    ],
  },
  {
    id: "util",
    label: "Útil",
    icon: "wrench",
    children: [
      {
        kind: "group",
        id: "mod-util-cadastro",
        label: "Cadastro",
        icon: "book-open",
        count: 37,
        children: CADASTRO_UTIL_CHILDREN,
      },
      {
        kind: "group",
        id: "mod-util-utilitarios",
        label: "Utilitários",
        icon: "wrench",
        count: 2,
        children: [
          {
            kind: "screen",
            id: "mod-util-configuracoes",
            label: "Configurações",
            screenKey: "/configuracoes/geral",
            icon: "settings",
          },
          {
            kind: "screen",
            id: "mod-util-permissoes",
            label: "Permissões",
            screenKey: "/configuracoes/permissoes",
            icon: "shield-check",
          },
        ],
      },
    ],
  },
  {
    id: "medcenter",
    label: "Medcenter",
    icon: "box",
    isEmptyModule: true,
    emptyMessage:
      "O módulo Medcenter está presente na barra do ERP (Homologação - Frota) sem submódulos habilitados para este ambiente.",
    children: [],
  },
];

let cachedFlatScreens: FlatErpScreen[] | null = null;

function collectScreensFromNodes(
  nodes: ErpNavNode[],
  moduleName: string,
  trail: string[],
  map: Map<string, FlatErpScreen>
) {
  for (const node of nodes) {
    if (node.kind === "screen") {
      if (!map.has(node.screenKey)) {
        map.set(node.screenKey, {
          screenKey: node.screenKey,
          label: node.label,
          moduleName,
          breadcrumb: [...trail, node.label],
          icon: node.icon,
        });
      }
    } else {
      collectScreensFromNodes(
        node.children,
        moduleName,
        [...trail, node.label],
        map
      );
    }
  }
}

export function getAllErpScreens(): FlatErpScreen[] {
  if (cachedFlatScreens) return cachedFlatScreens;
  const map = new Map<string, FlatErpScreen>();

  // Prioritize module-specific ownership first when screens appear in both Dashboards/Cadastros and Modules
  const orderedModules = [
    ...ERP_RAIL_MODULES.filter((m) => m.dividerBefore || m.id === "fluxos" || m.id === "util"),
    ...ERP_RAIL_MODULES.filter((m) => !m.dividerBefore && m.id !== "fluxos" && m.id !== "util"),
  ];

  for (const mod of orderedModules) {
    if (mod.children.length === 0) continue;
    collectScreensFromNodes(mod.children, mod.label, [mod.label], map);
  }

  cachedFlatScreens = Array.from(map.values());
  return cachedFlatScreens;
}

export function findErpScreenByKey(
  screenKey: string
): FlatErpScreen | undefined {
  return getAllErpScreens().find((s) => s.screenKey === screenKey);
}

export function collectScreenKeysInNode(node: ErpNavNode): string[] {
  if (node.kind === "screen") return [node.screenKey];
  const keys = new Set<string>();
  for (const child of node.children) {
    for (const k of collectScreenKeysInNode(child)) {
      keys.add(k);
    }
  }
  return Array.from(keys);
}

export function collectScreenKeysInModule(mod: ErpRailModule): string[] {
  const keys = new Set<string>();
  for (const child of mod.children) {
    for (const k of collectScreenKeysInNode(child)) {
      keys.add(k);
    }
  }
  return Array.from(keys);
}
