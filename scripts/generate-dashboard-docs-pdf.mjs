import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, "docs");
const PUBLIC_DOCS_DIR = path.join(ROOT, "public", "docs");
const PDF_FILENAME = "Documentacao_Dashboard_QA_Graficos.pdf";
const TEMP_HTML = path.join(DOCS_DIR, "_tmp_dashboard_docs.html");
const OUT_DOCS_PDF = path.join(DOCS_DIR, PDF_FILENAME);
const OUT_PUBLIC_PDF = path.join(PUBLIC_DOCS_DIR, PDF_FILENAME);

const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

function findBrowserExecutable() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Documentação — Gráficos do Dashboard QA | QualityMax</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 15mm 16mm 15mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: "Segoe UI", Inter, Roboto, Arial, sans-serif;
      color: #181a20;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cover-banner {
      background: linear-gradient(135deg, #4c38ab 0%, #31237a 55%, #0e7490 100%);
      color: #ffffff;
      border-radius: 16px;
      padding: 24px 26px;
      margin-bottom: 18px;
    }
    .badge {
      display: inline-block;
      background: rgba(255, 255, 255, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.28);
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    h1 {
      margin: 0 0 6px 0;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 0;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.9);
      max-width: 620px;
    }
    .meta-row {
      margin-top: 14px;
      display: flex;
      gap: 16px;
      font-size: 10px;
      color: rgba(255, 255, 255, 0.85);
      border-top: 1px solid rgba(255, 255, 255, 0.2);
      padding-top: 10px;
    }
    .section {
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .section-title {
      font-size: 14px;
      font-weight: 800;
      color: #181a20;
      margin: 0 0 8px 0;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .pill-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 7px;
      background: #4c38ab;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
    }
    .card {
      border: 1px solid #e2e7f0;
      border-radius: 12px;
      padding: 14px 16px;
      background: #f9fafc;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .mini-card {
      border: 1px solid #e2e7f0;
      border-radius: 12px;
      padding: 12px 13px;
      background: #ffffff;
      position: relative;
      overflow: hidden;
    }
    .top-bar {
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 3.5px;
    }
    .mini-card h3 {
      margin: 2px 0 4px 0;
      font-size: 12.5px;
      font-weight: 800;
    }
    .mini-card p {
      margin: 0 0 6px 0;
      color: #4b5563;
      font-size: 10.5px;
    }
    .rule-box {
      background: #f1f4f9;
      border-radius: 8px;
      padding: 7px 9px;
      font-size: 10px;
      color: #1f2937;
    }
    .highlight-box {
      border-left: 4px solid #4c38ab;
      background: #f4f2ff;
      border-radius: 0 10px 10px 0;
      padding: 10px 14px;
      margin-top: 8px;
      font-size: 10.5px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      margin-top: 6px;
    }
    th, td {
      border: 1px solid #e2e7f0;
      padding: 7px 9px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f1f4f9;
      font-weight: 800;
      color: #181a20;
    }
    .page-break {
      page-break-before: always;
    }
    .footer-note {
      margin-top: 14px;
      border-top: 1px solid #e2e7f0;
      padding-top: 8px;
      font-size: 9.5px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    ul {
      margin: 4px 0 0 0;
      padding-left: 16px;
    }
    li {
      margin-bottom: 3px;
    }
  </style>
</head>
<body>

  <!-- CAPA / HEADER -->
  <div class="cover-banner">
    <div class="badge">QualityMax • Documentação Funcional</div>
    <h1>Como Funcionam os Gráficos do Dashboard QA</h1>
    <p class="subtitle">
      Guia completo e claro para entender a origem dos números, as regras de contagem diária, semanal e mensal, e o impacto do campo <strong>Prazo de entrega (Dev ou QA)</strong> nos painéis da plataforma.
    </p>
    <div class="meta-row">
      <span><strong>Plataforma:</strong> QualityMax QA (ERP GerenteMax)</span>
      <span><strong>Fuso horário padrão:</strong> Brasília (America/Sao_Paulo)</span>
      <span><strong>Fonte dos dados:</strong> Boards QA &amp; Histórico de Movimentações</span>
    </div>
  </div>

  <!-- DIAGRAMA DE FLUXO GERAL -->
  <div class="section">
    <h2 class="section-title"><span class="pill-num">0</span> Visão Geral do Fluxo no Board</h2>
    <div class="card">
      <p style="margin:0 0 10px 0;">
        Todos os 5 gráficos do <strong>Dashboard QA</strong> leem automaticamente os cards e o histórico de movimentação das colunas do Board (incluindo os cards sincronizados com o Azure DevOps).
      </p>
      <svg viewBox="0 0 740 94" width="100%" height="auto" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
          </marker>
        </defs>
        <!-- Box 1: Aguardando teste -->
        <rect x="8" y="14" width="175" height="64" rx="12" fill="#fffbeb" stroke="#f59e0b" stroke-width="1.8"/>
        <text x="95" y="38" text-anchor="middle" font-size="11.5" font-weight="800" fill="#b45309">Aguardando teste</text>
        <text x="95" y="56" text-anchor="middle" font-size="9.5" fill="#78350f">Alimenta o gráfico</text>
        <text x="95" y="69" text-anchor="middle" font-size="9.5" font-weight="700" fill="#d97706">"Para Testar"</text>

        <line x1="185" y1="46" x2="227" y2="46" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)" />

        <!-- Box 2: Em teste -->
        <rect x="232" y="14" width="165" height="64" rx="12" fill="#f5f3ff" stroke="#7c3aed" stroke-width="1.8"/>
        <text x="314" y="38" text-anchor="middle" font-size="11.5" font-weight="800" fill="#5b21b6">Em teste</text>
        <text x="314" y="56" text-anchor="middle" font-size="9.5" fill="#4c1d95">Tela em validação</text>
        <text x="314" y="69" text-anchor="middle" font-size="9.5" fill="#6d28d9">pelo analista QA</text>

        <line x1="399" y1="32" x2="452" y2="24" stroke="#10b981" stroke-width="2" marker-end="url(#arrow)" />
        <line x1="399" y1="60" x2="452" y2="68" stroke="#f43f5e" stroke-width="2" marker-end="url(#arrow)" />

        <!-- Box 3: Aprovado -->
        <rect x="458" y="4" width="130" height="38" rx="10" fill="#ecfdf5" stroke="#10b981" stroke-width="1.6"/>
        <text x="523" y="21" text-anchor="middle" font-size="11" font-weight="800" fill="#047857">Aprovado</text>
        <text x="523" y="34" text-anchor="middle" font-size="9" fill="#065f46">Conta em "Testado"</text>

        <!-- Box 4: Reprovado -->
        <rect x="458" y="50" width="130" height="38" rx="10" fill="#fff1f2" stroke="#f43f5e" stroke-width="1.6"/>
        <text x="523" y="67" text-anchor="middle" font-size="11" font-weight="800" fill="#be123c">Reprovado</text>
        <text x="523" y="80" text-anchor="middle" font-size="9" fill="#9f1239">Conta em "Testado"</text>

        <!-- Box 5: Semana & Mes -->
        <line x1="590" y1="46" x2="612" y2="46" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)" />
        <rect x="616" y="14" width="118" height="64" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.6"/>
        <text x="675" y="37" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1d4ed8">Semana &amp; Mês</text>
        <text x="675" y="53" text-anchor="middle" font-size="9" fill="#1e40af">Soma os testados</text>
        <text x="675" y="66" text-anchor="middle" font-size="9" fill="#1e40af">por dia e mês</text>
      </svg>
    </div>
  </div>

  <!-- OS 3 GRÁFICOS SUPERIORES -->
  <div class="section">
    <h2 class="section-title"><span class="pill-num">1</span> Os 3 Gráficos Principais do Dia</h2>
    <div class="grid-3">
      <div class="mini-card">
        <div class="top-bar" style="background:#f59e0b;"></div>
        <h3>1. Para Testar</h3>
        <p>Mostra quantas telas/demandas estão prontas na fila esperando o QA iniciar a validação.</p>
        <div class="rule-box">
          <strong>Regra exata:</strong><br/>
          Conta os cards principais que estão atualmente na coluna <strong>"Aguardando teste"</strong>.<br/><br/>
          <strong>Extra no card:</strong> exibe quantos estão em <em>"Em teste"</em> no momento e a quebra por Tarefa, Alteração e Bug.
        </div>
      </div>

      <div class="mini-card">
        <div class="top-bar" style="background:#10b981;"></div>
        <h3>2. Testado</h3>
        <p>Mede tudo o que foi efetivamente testado pelo QA no dia selecionado e teve veredito.</p>
        <div class="rule-box">
          <strong>Regra exata:</strong><br/>
          Conta todo card que saiu da coluna <strong>"Em teste"</strong> e foi movido para <strong>"Aprovado"</strong> (verde) ou <strong>"Reprovado"</strong> (vermelho) naquela data.<br/><br/>
          <strong>Meta do dia:</strong> compara com o total de demandas do dia (Testados + Em teste + Aguardando teste).
        </div>
      </div>

      <div class="mini-card">
        <div class="top-bar" style="background:#e11d48;"></div>
        <h3>3. Crítico</h3>
        <p>Alerta imediato sobre telas que estão ficando para trás com o passar dos dias.</p>
        <div class="rule-box">
          <strong>Regra exata:</strong><br/>
          Conta apenas cards com <strong>Prazo de entrega</strong> vencido cujo responsável marcado no prazo seja <strong>QA</strong> e que ainda não chegaram em <em>Aprovado</em>, <em>Reprovado</em> ou colunas finais.<br/><br/>
          <strong>Separação:</strong> mostra quantos estão atrasados 1–2d, 3–5d e 6+ dias.
        </div>
      </div>
    </div>

    <div class="highlight-box">
      <strong>Importante sobre o campo "Prazo de entrega (Dev ou QA)":</strong> Na lateral direita de cada card do Board existe o novo campo <em>Prazo de entrega</em> com a opção <strong>Dev</strong> ou <strong>QA</strong> logo abaixo. Se um prazo estiver marcado como <strong>Dev</strong>, ele <strong>não</strong> entra no gráfico <em>Crítico</em> do QA — apenas prazos marcados como <strong>QA</strong> alimentam esse gráfico.
    </div>
  </div>

  <!-- QUEBRA DE PÁGINA PARA OS GRÁFICOS INFERIORES E TABELA -->
  <div class="page-break"></div>

  <!-- GRÁFICOS DE PRODUTIVIDADE SEMANAL E MENSAL -->
  <div class="section">
    <h2 class="section-title"><span class="pill-num">2</span> Gráficos de Produtividade (Semana e Mês)</h2>
    <div class="grid-2">
      <div class="mini-card">
        <div class="top-bar" style="background:linear-gradient(90deg,#5b3fd9,#3b82f6,#14d6c4);"></div>
        <h3>4. Produtividade Semanal (Curva Estriada)</h3>
        <p>Exibe o ritmo diário de segunda a domingo, destacando em quais dias da semana você testou mais demandas.</p>
        <svg viewBox="0 0 320 110" width="100%" height="auto" style="margin:6px 0 8px 0;">
          <defs>
            <linearGradient id="docStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#5b3fd9" />
              <stop offset="50%" stop-color="#3b82f6" />
              <stop offset="100%" stop-color="#14d6c4" />
            </linearGradient>
            <linearGradient id="docFill" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#5b3fd9" stop-opacity="0.72" />
              <stop offset="50%" stop-color="#3b82f6" stop-opacity="0.6" />
              <stop offset="100%" stop-color="#14d6c4" stop-opacity="0.5" />
            </linearGradient>
          </defs>
          <line x1="20" y1="90" x2="306" y2="90" stroke="#94a3b8" stroke-width="1.2" />
          <line x1="20" y1="14" x2="20" y2="90" stroke="#94a3b8" stroke-width="1.2" />
          <path d="M 28 86 C 55 86, 62 48, 82 48 C 102 48, 118 76, 146 76 C 174 76, 192 20, 214 20 C 236 20, 255 68, 296 84 L 296 90 L 28 90 Z" fill="url(#docFill)" />
          <path d="M 28 86 C 55 86, 62 48, 82 48 C 102 48, 118 76, 146 76 C 174 76, 192 20, 214 20 C 236 20, 255 68, 296 84" fill="none" stroke="url(#docStroke)" stroke-width="3" stroke-linecap="round" />
          <circle cx="214" cy="20" r="4.5" fill="#5b3fd9" stroke="#ffffff" stroke-width="1.8" />
          <text x="214" y="12" text-anchor="middle" font-size="8.5" font-weight="800" fill="#4c38ab">Dia Pico</text>
          <text x="36" y="102" font-size="8" fill="#64748b">Seg</text>
          <text x="82" y="102" font-size="8" fill="#64748b">Ter</text>
          <text x="128" y="102" font-size="8" fill="#64748b">Qua</text>
          <text x="174" y="102" font-size="8" fill="#64748b">Qui</text>
          <text x="214" y="102" font-size="8" font-weight="700" fill="#4c38ab">Sex</text>
          <text x="256" y="102" font-size="8" fill="#64748b">Sáb</text>
          <text x="292" y="102" font-size="8" fill="#64748b">Dom</text>
        </svg>
        <div class="rule-box">
          <strong>Como funciona:</strong>
          <ul>
            <li>Cada ponto representa o total de cards testados naquele dia (saíram de <em>Em teste</em> → <em>Aprovado</em> ou <em>Reprovado</em>).</li>
            <li>Os pontos luminosos destacam os <strong>dias de maior pico</strong> na semana.</li>
            <li>Você pode navegar para semanas anteriores e clicar em qualquer dia para abrir a lista exata de cards testados.</li>
          </ul>
        </div>
      </div>

      <div class="mini-card">
        <div class="top-bar" style="background:linear-gradient(90deg,#14d6c4,#10b981);"></div>
        <h3>5. Produtividade do Mês</h3>
        <p>Consolida toda a entrega do QA dia a dia ao longo do mês com visão Diária ou Acumulada.</p>
        <svg viewBox="0 0 320 110" width="100%" height="auto" style="margin:6px 0 8px 0;">
          <line x1="20" y1="90" x2="306" y2="90" stroke="#94a3b8" stroke-width="1.2" />
          <line x1="20" y1="14" x2="20" y2="90" stroke="#94a3b8" stroke-width="1.2" />
          <line x1="20" y1="54" x2="306" y2="54" stroke="#f59e0b" stroke-dasharray="4 3" stroke-width="1.2" />
          <rect x="34" y="64" width="12" height="26" rx="2.5" fill="#14d6c4" />
          <rect x="64" y="42" width="12" height="48" rx="2.5" fill="#3b82f6" />
          <rect x="94" y="70" width="12" height="20" rx="2.5" fill="#14d6c4" />
          <rect x="124" y="24" width="12" height="66" rx="2.5" fill="#10b981" />
          <rect x="124" y="16" width="12" height="8" rx="2" fill="#f43f5e" />
          <rect x="154" y="52" width="12" height="38" rx="2.5" fill="#3b82f6" />
          <rect x="184" y="34" width="12" height="56" rx="2.5" fill="#14d6c4" />
          <rect x="214" y="60" width="12" height="30" rx="2.5" fill="#10b981" />
          <rect x="244" y="40" width="12" height="50" rx="2.5" fill="#3b82f6" />
          <rect x="274" y="28" width="12" height="62" rx="2.5" fill="#10b981" />
          <text x="302" y="49" text-anchor="end" font-size="8" font-weight="700" fill="#d97706">Média/dia</text>
        </svg>
        <div class="rule-box">
          <strong>Como funciona:</strong>
          <ul>
            <li><strong>Modo Diário:</strong> barras empilhadas mostrando Aprovados (verde/ciano) e Reprovados (vermelho) por dia + linha tracejada de média diária.</li>
            <li><strong>Modo Acumulado:</strong> curva crescente mostrando a soma acumulada no mês.</li>
            <li><strong>Indicadores:</strong> Total do Mês, Média por Dia Ativo, Taxa de Aprovação (%) e Melhor Dia.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>

  <!-- TABELA RESUMO -->
  <div class="section">
    <h2 class="section-title"><span class="pill-num">3</span> Tabela Rápida de Regras e Filtros</h2>
    <table>
      <thead>
        <tr>
          <th style="width:18%;">Gráfico</th>
          <th style="width:32%;">O que entra na contagem</th>
          <th style="width:28%;">O que NÃO entra</th>
          <th style="width:22%;">Interação ao clicar</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Para Testar</strong></td>
          <td>Cards principais na coluna <em>Aguardando teste</em>.</td>
          <td>Bugs filhos aninhados no card pai e cards em outras colunas.</td>
          <td>Abre a lista de cards aguardando validação.</td>
        </tr>
        <tr>
          <td><strong>Testado</strong></td>
          <td>Cards movidos de <em>Em teste</em> para <em>Aprovado</em> ou <em>Reprovado</em> na data selecionada (1 contagem por card/dia).</td>
          <td>Movimentações entre colunas de Dev (ex.: <em>A fazer → Em desenvolvimento</em>).</td>
          <td>Exibe cada card testado com horário e resultado (Aprovado/Reprovado).</td>
        </tr>
        <tr>
          <td><strong>Crítico</strong></td>
          <td>Cards com <em>Prazo de entrega</em> vencido (antes da data selecionada) marcados como <strong>QA</strong> e ainda não concluídos.</td>
          <td>Prazos marcados como <strong>Dev</strong>, cards sem prazo ou já em <em>Aprovado / Reprovado / Publicado</em>.</td>
          <td>Lista priorizada do maior para o menor atraso em dias.</td>
        </tr>
        <tr>
          <td><strong>Produtividade Semanal</strong></td>
          <td>Total de cards testados em cada dia da semana (Seg–Dom), destacando os dias de pico.</td>
          <td>Cards apenas editados sem saída de <em>Em teste</em>.</td>
          <td>Abre os cards testados no dia clicado; setas mudam a semana.</td>
        </tr>
        <tr>
          <td><strong>Produtividade do Mês</strong></td>
          <td>Todos os cards testados no mês selecionado (visão diária e acumulada).</td>
          <td>Meses vazios sem movimentação de saída de <em>Em teste</em>.</td>
          <td>Abre os cards do dia clicado; alterna entre Diário e Acumulado.</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- BOAS PRÁTICAS -->
  <div class="section">
    <h2 class="section-title"><span class="pill-num">4</span> Boas Práticas para Números Sempre Precisos</h2>
    <div class="card">
      <ul>
        <li><strong>Movimentação correta no Board:</strong> sempre passe o card por <em>Em teste</em> antes de movê-lo para <em>Aprovado</em> ou <em>Reprovado</em> — isso registra o histórico usado nos gráficos <em>Testado</em>, <em>Semana</em> e <em>Mês</em>.</li>
        <li><strong>Uso correto do Prazo de entrega:</strong> ao preencher a data no card, selecione <strong>Dev</strong> enquanto a demanda estiver no prazo de desenvolvimento e troque para <strong>QA</strong> quando o prazo pertencer ao time de testes.</li>
        <li><strong>Filtro por QA e Data:</strong> no topo do Dashboard QA é possível navegar por qualquer dia anterior ou filtrar por um analista de QA específico.</li>
      </ul>
    </div>
    <div class="footer-note">
      <span>QualityMax — Plataforma de Quality Assurance | GerenteMax</span>
      <span>Documento gerado automaticamente</span>
    </div>
  </div>
</body>
</html>`;

fs.mkdirSync(DOCS_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DOCS_DIR, { recursive: true });
fs.writeFileSync(TEMP_HTML, html, "utf8");

const browserPath = findBrowserExecutable();
if (!browserPath) {
  throw new Error("Chrome/Edge não encontrado para gerar o PDF.");
}

const fileUrl = pathToFileURL(TEMP_HTML).href;
execFileSync(
  browserPath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-pdf-header-footer",
    `--print-to-pdf=${OUT_DOCS_PDF}`,
    fileUrl,
  ],
  { stdio: "inherit" }
);

fs.copyFileSync(OUT_DOCS_PDF, OUT_PUBLIC_PDF);
fs.unlinkSync(TEMP_HTML);

const statDocs = fs.statSync(OUT_DOCS_PDF);
const statPublic = fs.statSync(OUT_PUBLIC_PDF);
console.log(
  `PDFs gerados com sucesso:\n- ${OUT_DOCS_PDF} (${statDocs.size} bytes)\n- ${OUT_PUBLIC_PDF} (${statPublic.size} bytes)`
);
