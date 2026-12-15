import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COLORS, Diagram, legend } from './lib.mjs';

const OUT = process.argv[2];
const COL = [40, 260, 480, 700, 920, 1140, 1360];
const W = 190;
const H = 104;

/** Event storming board: rows of [kind, text] cells chained left to right. */
function eventStorming(title, subtitle, rows, extras = () => {}) {
  const d = new Diagram(title, { width: 1600, height: 170 + rows.length * 150 + 40 });
  d.text(40, 20, title, { fontSize: 28, bold: true });
  d.text(40, 58, subtitle, { fontSize: 15, color: '#495057' });
  legend(d, 40, 96);
  const grid = [];
  rows.forEach((cells, r) => {
    const y = 160 + r * 150;
    const nodes = cells.map((cell, c) => {
      if (!cell) return null;
      const [kind, text, opts = {}] = cell;
      const small = kind === 'actor';
      return d.box(
        COL[c] + (small ? 25 : 0),
        y + (small ? 17 : 0),
        small ? W - 50 : W,
        small ? H - 34 : H,
        text,
        {
          fill: COLORS[kind],
          fontSize: 15,
          ...opts,
        },
      );
    });
    grid.push(nodes);
    // chain only adjacent cells: an empty column breaks the flow
    for (let i = 0; i < nodes.length - 1; i++) {
      if (nodes[i] && nodes[i + 1]) d.arrow(nodes[i], nodes[i + 1]);
    }
  });
  extras(d, grid);
  return d;
}

const diagrams = {};

diagrams['01-event-storming-criacao-os'] = eventStorming(
  'Event Storming 1 — Criação da Ordem de Serviço',
  'Do atendimento ao orçamento disponível para aprovação. Eventos em português (linguagem ubíqua) com o nome usado no código.',
  [
    [
      ['actor', 'Atendente'],
      ['command', 'Identificar cliente\npor CPF/CNPJ'],
      ['aggregate', 'Cliente\n(Customer)'],
      ['event', 'Cliente identificado'],
      ['policy', 'Placa ainda não\ncadastrada? Cadastrar\nveículo do cliente'],
      ['event', 'Veículo cadastrado'],
    ],
    [
      ['actor', 'Atendente'],
      ['command', 'Abrir Ordem\nde Serviço'],
      ['aggregate', 'Ordem de Serviço\n(ServiceOrder)'],
      ['event', 'OS aberta\n[Recebida]\nServiceOrderOpened'],
    ],
    [
      ['actor', 'Mecânico'],
      ['command', 'Iniciar diagnóstico'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Diagnóstico iniciado\n[Em diagnóstico]\nDiagnosisStarted'],
    ],
    [
      ['actor', 'Mecânico'],
      ['command', 'Incluir serviços,\npeças e insumos'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Itens incluídos\nna OS'],
      [
        'policy',
        'Serviço precisa estar\nativo; peça só entra\nse houver estoque;\npreço é congelado',
      ],
      ['readmodel', 'Catálogo de serviços\ne estoque disponível'],
    ],
    [
      ['actor', 'Atendente'],
      ['command', 'Gerar orçamento'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Orçamento gerado\n[Aguardando aprovação]\nBudgetIssued'],
      ['policy', 'Total = Σ serviços\n+ Σ peças/insumos\n(automático)'],
      ['readmodel', 'Orçamento disponível\npara o cliente\n(API pública)'],
    ],
  ],
);

diagrams['02-event-storming-acompanhamento-os'] = eventStorming(
  'Event Storming 2 — Acompanhamento da Ordem de Serviço',
  'Aprovação/rejeição do orçamento, execução e entrega. Cada ação altera o status automaticamente.',
  [
    [
      ['actor', 'Cliente'],
      ['command', 'Consultar andamento\n(API pública +\nCPF/CNPJ)'],
      ['readmodel', 'Status, histórico,\nitens e orçamento\nda OS'],
    ],
    [
      ['actor', 'Cliente'],
      ['command', 'Aprovar orçamento'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Orçamento aprovado\nBudgetApproved'],
      ['policy', 'Ao aprovar: baixar\npeças do estoque na\nmesma transação'],
      ['event', 'Execução iniciada\n[Em execução]\nServiceExecutionStarted'],
    ],
    [
      ['actor', 'Cliente'],
      ['command', 'Rejeitar orçamento'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Orçamento rejeitado\nBudgetRejected'],
      ['policy', 'Rejeitado: encerrar\nsem execução e sem\nbaixar estoque'],
      ['event', 'OS finalizada\nsem execução\n[Finalizada]'],
    ],
    [
      ['actor', 'Mecânico'],
      ['command', 'Finalizar serviço'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'OS finalizada\n[Finalizada]\nServiceOrderCompleted'],
      ['policy', 'Tempo de execução =\nFinalizada − Em execução\n(histórico de status)'],
      ['readmodel', 'Tempo médio de\nexecução (geral e\npor serviço)'],
    ],
    [
      ['actor', 'Atendente'],
      ['command', 'Entregar veículo'],
      ['aggregate', 'Ordem de Serviço'],
      ['event', 'Veículo entregue\n[Entregue]\nVehicleDelivered'],
      null,
      ['hotspot', 'Transição fora do\nfluxo (ex.: entregar\nantes de finalizar)\n→ erro 422'],
    ],
  ],
);

diagrams['03-event-storming-pecas-insumos'] = eventStorming(
  'Event Storming 3 — Gestão de peças e insumos',
  'Cadastro, entrada e baixa de estoque. A baixa é disparada pela aprovação do orçamento no contexto de Ordem de Serviço.',
  [
    [
      ['actor', 'Gestor'],
      ['command', 'Cadastrar peça\nou insumo'],
      ['aggregate', 'Peça / Insumo\n(Part)'],
      ['event', 'Peça cadastrada'],
    ],
    [
      ['actor', 'Gestor'],
      ['command', 'Registrar entrada\nde estoque'],
      ['aggregate', 'Peça / Insumo'],
      ['event', 'Estoque reabastecido\nPartRestocked'],
    ],
    [
      ['event', 'Orçamento aprovado\n(contexto OS)', { dashed: true }],
      ['command', 'Baixar estoque\nda OS'],
      ['aggregate', 'Peça / Insumo'],
      ['event', 'Peça baixada\ndo estoque\nPartWithdrawn'],
      ['policy', 'Estoque chegou\nao mínimo?'],
      ['event', 'Estoque abaixo\ndo mínimo\nPartStockBelowMinimum'],
    ],
    [
      ['hotspot', 'Duas OS disputando\na mesma peça'],
      ['policy', 'Lock otimista\n(version) + rollback\nda transação'],
      ['policy', 'Estoque nunca\nfica negativo\n(invariante)'],
      ['hotspot', 'Estoque insuficiente\nna aprovação →\nerro 422, nada\né gravado'],
      null,
      ['readmodel', 'Peças abaixo do\nmínimo\n(?belowMinimum=true)'],
    ],
  ],
  (d, grid) => {
    d.arrow(grid[2][5], grid[3][5]);
  },
);

// ---------- Context map ----------
{
  const d = new Diagram('Mapa de Contextos', { width: 1500, height: 860 });
  d.text(40, 20, 'Mapa de Contextos (Bounded Contexts)', { fontSize: 28, bold: true });
  d.text(
    40,
    58,
    'Monólito modular: cada contexto é um módulo NestJS em src/modules/<contexto>. U = upstream, D = downstream.',
    {
      fontSize: 15,
      color: '#495057',
    },
  );
  const os = d.box(
    560,
    330,
    380,
    200,
    '«Core Domain»\nOrdem de Serviço\nservice-order\n\nOS, Orçamento, Status,\nHistórico, Tempo de execução',
    {
      fill: COLORS.core,
      fontSize: 17,
    },
  );
  const reg = d.box(
    60,
    100,
    340,
    170,
    '«Supporting»\nCadastro\nregistry\n\nCliente (CPF/CNPJ), Veículo',
    {
      fill: COLORS.context,
      fontSize: 17,
    },
  );
  const cat = d.box(
    1100,
    100,
    340,
    170,
    '«Supporting»\nCatálogo e Estoque\ncatalog\n\nServiço, Peça/Insumo, Estoque',
    {
      fill: COLORS.context,
      fontSize: 17,
    },
  );
  const idn = d.box(
    60,
    640,
    340,
    150,
    '«Generic»\nIdentidade e Acesso\nidentity\n\nUsuário, Login, JWT',
    {
      fill: COLORS.generic,
      fontSize: 17,
    },
  );
  const cli = d.box(1100, 640, 340, 150, 'Cliente da oficina\n(app / integração externa)', {
    fill: COLORS.external,
    fontSize: 17,
    dashed: true,
  });
  d.arrow(reg, os, { label: 'U → D  Cliente-Fornecedor\nCustomerService / VehicleService' });
  d.arrow(cat, os, {
    label: 'U → D  Cliente-Fornecedor\n+ ACL: OrderItemResolver\nPartService (baixa de estoque)',
  });
  d.arrow(idn, os, {
    label: 'JwtAuthGuard protege\n/api/admin/** de todos\nos contextos',
    dashed: true,
  });
  d.arrow(cli, os, { label: 'OHS / Linguagem Publicada\n/api/public/service-orders' });
  d.box(
    560,
    690,
    380,
    110,
    'Kernel compartilhado (shared)\nDocument, LicensePlate, Money,\nAggregateRoot, DomainError, portas',
    {
      fill: COLORS.note,
      fontSize: 15,
    },
  );
  diagrams['04-mapa-de-contextos'] = d;
}

// ---------- Domain model ----------
{
  const d = new Diagram('Modelo de domínio', { width: 1600, height: 960 });
  d.text(40, 20, 'Modelo de domínio — Agregados, Entidades e Objetos de Valor', {
    fontSize: 28,
    bold: true,
  });
  d.text(
    40,
    58,
    'Agregados referenciam outros agregados apenas por id. Itens da OS guardam um snapshot (nome e preço) do catálogo.',
    {
      fontSize: 15,
      color: '#495057',
    },
  );
  d.box(30, 100, 900, 600, '', { fill: '#fffaf0', dashed: true, stroke: '#e8590c' });
  d.text(50, 110, 'Agregado Ordem de Serviço', { fontSize: 18, bold: true, color: '#d9480f' });
  const os = d.box(
    60,
    150,
    380,
    330,
    '«Aggregate Root» ServiceOrder (Ordem de Serviço)\n\nid, number, status: ServiceOrderStatus\ncustomerId, vehicleId (referências)\nnotes, createdAt, version\n\nstartDiagnosis()\nissueBudget(): Budget\napproveBudget() / rejectBudget()\ncomplete() / deliver()\nestimatedTotal: Money\nexecutionMinutes',
    { fill: COLORS.aggregate, align: 'left', fontSize: 15 },
  );
  const si = d.box(
    520,
    150,
    360,
    100,
    '«Value Object» ServiceItem\nserviceId, name, unitPrice: Money, quantity',
    {
      fill: COLORS.white,
      align: 'left',
      fontSize: 14,
    },
  );
  const pi = d.box(
    520,
    280,
    360,
    100,
    '«Value Object» PartItem (peça/insumo)\npartId, name, unitPrice: Money, quantity',
    {
      fill: COLORS.white,
      align: 'left',
      fontSize: 14,
    },
  );
  const bu = d.box(
    520,
    410,
    360,
    100,
    '«Value Object» Budget (Orçamento)\ntotal: Money, issuedAt\ndecision: APPROVED | REJECTED, decidedAt',
    {
      fill: COLORS.white,
      align: 'left',
      fontSize: 14,
    },
  );
  const sc = d.box(
    520,
    540,
    360,
    100,
    '«Value Object» StatusChange (histórico)\nstatus, changedAt',
    {
      fill: COLORS.white,
      align: 'left',
      fontSize: 14,
    },
  );
  const st = d.box(
    60,
    540,
    380,
    130,
    '«Enum» ServiceOrderStatus\nRECEIVED, IN_DIAGNOSIS,\nAWAITING_APPROVAL, IN_PROGRESS,\nCOMPLETED, DELIVERED',
    {
      fill: COLORS.white,
      align: 'left',
      fontSize: 14,
    },
  );
  for (const child of [si, pi, bu, sc]) d.arrow(os, child);
  d.arrow(os, st, { dashed: true });

  const service = d.box(
    1040,
    130,
    520,
    140,
    '«Aggregate Root» RepairService (Serviço) — Catálogo\nname, description, price: Money\nestimatedMinutes, active',
    {
      fill: COLORS.context,
      align: 'left',
      fontSize: 14,
    },
  );
  const part = d.box(
    1040,
    290,
    520,
    170,
    '«Aggregate Root» Part (Peça/Insumo) — Estoque\nsku, name, type: PART | SUPPLY, price: Money\nstockQuantity, minimumStock, version\nrestock(), withdraw()  — estoque nunca negativo\nisBelowMinimum',
    {
      fill: COLORS.context,
      align: 'left',
      fontSize: 14,
    },
  );
  d.box(
    1040,
    560,
    520,
    130,
    '«Aggregate Root» Customer (Cliente) — Cadastro\nid, name, email, phone\ndocument: Document (CPF/CNPJ)\nreferenciado por customerId na OS',
    {
      fill: COLORS.context,
      align: 'left',
      fontSize: 14,
    },
  );
  d.box(
    1040,
    710,
    520,
    130,
    '«Aggregate Root» Vehicle (Veículo) — Cadastro\nlicensePlate: LicensePlate, brand, model, year\ncustomerId (dono)\nreferenciado por vehicleId na OS',
    {
      fill: COLORS.context,
      align: 'left',
      fontSize: 14,
    },
  );
  d.arrow(si, service, { dashed: true, label: 'snapshot de' });
  d.arrow(pi, part, { dashed: true, label: 'snapshot de' });
  d.box(
    30,
    760,
    900,
    150,
    '«Value Objects compartilhados» (src/shared/domain)\nDocument — CPF/CNPJ com dígitos verificadores (inclui CNPJ alfanumérico)\nLicensePlate — placa antiga (ABC1234) ou Mercosul (ABC1D23)\nMoney — valores em centavos inteiros',
    {
      fill: COLORS.note,
      align: 'left',
      fontSize: 14,
    },
  );
  diagrams['05-modelo-de-dominio'] = d;
}

// ---------- State machine ----------
{
  const d = new Diagram('Máquina de estados da OS', { width: 1600, height: 620 });
  d.text(40, 20, 'Máquina de estados da Ordem de Serviço', { fontSize: 28, bold: true });
  d.text(
    40,
    58,
    'Implementada em ServiceOrder.transitionTo() com a tabela ALLOWED_TRANSITIONS (service-order-status.ts).',
    {
      fontSize: 15,
      color: '#495057',
    },
  );
  const labels = [
    ['Recebida\nRECEIVED', COLORS.status],
    ['Em diagnóstico\nIN_DIAGNOSIS', COLORS.status],
    ['Aguardando aprovação\nAWAITING_APPROVAL', COLORS.status],
    ['Em execução\nIN_PROGRESS', COLORS.status],
    ['Finalizada\nCOMPLETED', COLORS.status],
    ['Entregue\nDELIVERED', COLORS.final],
  ];
  const s = labels.map(([t, fill], i) =>
    d.box(40 + i * 260, 190, 210, 90, t, { fill, fontSize: 15 }),
  );
  const commands = [
    'startDiagnosis()\nIniciar diagnóstico',
    'issueBudget()\nGerar orçamento',
    'approveBudget()\nAprovar (+ baixa estoque)',
    'complete()\nFinalizar',
    'deliver()\nEntregar',
  ];
  commands.forEach((c, i) => d.arrow(s[i], s[i + 1], { label: c, labelOffset: [0, -75] }));
  d.arrow(s[2], s[4], {
    label: 'rejectBudget()\nRejeitar orçamento (sem execução)',
    via: [
      [665, 380],
      [1185, 380],
    ],
  });
  d.box(
    40,
    470,
    700,
    110,
    'Regras\n• Itens só podem ser incluídos em Recebida ou Em diagnóstico\n• Orçamento exige ao menos um serviço, peça ou insumo\n• Qualquer outra transição → BusinessRuleError (HTTP 422)',
    {
      fill: COLORS.note,
      align: 'left',
      fontSize: 14,
    },
  );
  d.box(
    780,
    470,
    780,
    110,
    'Tempo de execução\n• Calculado pelo histórico: entrada em Finalizada − entrada em Em execução\n• GET /api/admin/service-orders/metrics/execution-time (geral e por serviço)',
    {
      fill: COLORS.note,
      align: 'left',
      fontSize: 14,
    },
  );
  diagrams['06-maquina-de-estados-os'] = d;
}

// ---------- C4 level 1 ----------
{
  const d = new Diagram('C4 Contexto', { width: 1400, height: 700 });
  d.text(40, 20, 'C4 — Nível 1: Diagrama de Contexto', { fontSize: 28, bold: true });
  const customer = d.box(
    40,
    220,
    300,
    140,
    '[Pessoa]\nCliente da oficina\nAcompanha a OS e aprova\nou rejeita o orçamento',
    {
      fill: COLORS.person,
      fontSize: 15,
    },
  );
  const staff = d.box(
    40,
    500,
    300,
    140,
    '[Pessoa]\nAtendente / Mecânico / Gestor\nAbre OS, faz diagnóstico,\ngerencia cadastros e estoque',
    {
      fill: COLORS.person,
      fontSize: 15,
    },
  );
  const system = d.box(
    620,
    200,
    380,
    180,
    '[Sistema de software]\nSistema Integrado de Atendimento\ne Execução de Serviços\n\nAPI REST (MVP back-end)',
    {
      fill: COLORS.system,
      textColor: '#ffffff',
      fontSize: 16,
    },
  );
  const app = d.box(1180, 220, 200, 140, '[Externo — fora do MVP]\nApp / portal\ndo cliente', {
    fill: COLORS.generic,
    dashed: true,
    fontSize: 14,
  });
  d.arrow(customer, system, {
    label: 'Consulta andamento e\ndecide orçamento\n[HTTPS, API pública + CPF/CNPJ]',
  });
  d.arrow(staff, system, { label: 'Opera a oficina\n[HTTPS + JWT]' });
  d.arrow(app, system, { label: 'Usa /api/public/**', dashed: true });
  diagrams['07-c4-contexto'] = d;
}

// ---------- C4 level 2 ----------
{
  const d = new Diagram('C4 Containers', { width: 1400, height: 760 });
  d.text(40, 20, 'C4 — Nível 2: Diagrama de Containers', { fontSize: 28, bold: true });
  const customer = d.box(60, 120, 260, 110, '[Pessoa]\nCliente', {
    fill: COLORS.person,
    fontSize: 15,
  });
  const staff = d.box(60, 520, 260, 110, '[Pessoa]\nEquipe da oficina', {
    fill: COLORS.person,
    fontSize: 15,
  });
  d.box(420, 90, 940, 620, '', { dashed: true, stroke: '#1971c2' });
  d.text(440, 100, 'Sistema Integrado de Atendimento e Execução de Serviços  [docker-compose]', {
    fontSize: 16,
    bold: true,
    color: '#1971c2',
  });
  const api = d.box(
    500,
    260,
    380,
    200,
    '[Container: Node.js 22 + NestJS 11]\nAPI REST\n\nMonólito modular em camadas\n/api/admin/** (JWT)\n/api/public/** (cliente)',
    {
      fill: COLORS.container,
      fontSize: 15,
    },
  );
  const swagger = d.box(
    500,
    540,
    380,
    110,
    '[Container: Swagger UI]\nDocumentação OpenAPI\n/docs',
    { fill: COLORS.context, fontSize: 15 },
  );
  const db = d.box(
    1000,
    260,
    320,
    200,
    '[Container: PostgreSQL 17]\nBanco de dados\n\nClientes, veículos, catálogo,\nestoque, OS e histórico',
    {
      fill: COLORS.db,
      fontSize: 15,
    },
  );
  d.arrow(customer, api, { label: 'JSON/HTTPS' });
  d.arrow(staff, api, { label: 'JSON/HTTPS + Bearer JWT' });
  d.arrow(staff, swagger, { label: 'testa a API', dashed: true });
  d.arrow(swagger, api, { dashed: true });
  d.arrow(api, db, { label: 'Prisma ORM\n(SQL parametrizado,\ntransações ACID)' });
  diagrams['08-c4-containers'] = d;
}

// ---------- C4 level 3 / layers ----------
{
  const d = new Diagram('Camadas', { width: 1500, height: 860 });
  d.text(40, 20, 'C4 — Nível 3: Componentes da API e organização em camadas', {
    fontSize: 28,
    bold: true,
  });
  d.text(
    40,
    58,
    'Cada módulo (identity, registry, catalog, service-order) repete as mesmas camadas. As dependências apontam para o domínio.',
    {
      fontSize: 15,
      color: '#495057',
    },
  );
  const iface = d.box(
    60,
    110,
    1000,
    130,
    'Interface (interfaces/http)\nControllers REST, DTOs com class-validator, decorators do Swagger\nAdminController + JwtAuthGuard, DomainExceptionFilter (erro de domínio → HTTP)',
    {
      fill: COLORS.context,
      align: 'left',
      fontSize: 15,
    },
  );
  const app = d.box(
    60,
    290,
    1000,
    150,
    'Aplicação (application)\nCasos de uso: OpenServiceOrder, StartDiagnosis, AddItems, IssueBudget, DecideBudget,\nCompleteServiceOrder, DeliverVehicle, ServiceOrderQueries, ServiceOrderUnitOfWork\nServiços de aplicação: CustomerService, VehicleService, RepairServiceCatalog, PartService\nPortas: TransactionManager, EventPublisher, PasswordHasher, TokenService',
    {
      fill: COLORS.command,
      align: 'left',
      fontSize: 15,
    },
  );
  const dom = d.box(
    60,
    490,
    1000,
    150,
    'Domínio (domain) — sem dependência de framework ou banco\nAgregados: ServiceOrder, Part, Customer, Vehicle, RepairService, User\nObjetos de valor: Document, LicensePlate, Money, ServiceItem, PartItem, Budget\nRegras: máquina de estados, estoque nunca negativo, eventos de domínio\nPortas de repositório: ServiceOrderRepository, PartRepository, ...',
    {
      fill: COLORS.aggregate,
      align: 'left',
      fontSize: 15,
    },
  );
  const infra = d.box(
    60,
    690,
    1000,
    130,
    'Infraestrutura (infrastructure)\nRepositórios Prisma, PrismaTransactionManager (transação ambiente com AsyncLocalStorage)\nBcryptPasswordHasher, JwtTokenService, LoggingEventPublisher, PostgreSQL',
    {
      fill: COLORS.generic,
      align: 'left',
      fontSize: 15,
    },
  );
  d.arrow(iface, app);
  d.arrow(app, dom);
  d.arrow(infra, dom, {
    dashed: true,
    labelOffset: [0, 0],
    label: 'implementa as portas\n(inversão de dependência)',
    via: [
      [1160, 755],
      [1160, 565],
    ],
  });
  d.box(
    1220,
    110,
    250,
    300,
    'Módulos (bounded contexts)\n\nidentity\nregistry\ncatalog\nservice-order\n\nshared (kernel)',
    {
      fill: COLORS.note,
      fontSize: 15,
    },
  );
  diagrams['09-c4-componentes-camadas'] = d;
}

mkdirSync(join(OUT, 'excalidraw'), { recursive: true });
mkdirSync(join(OUT, 'img'), { recursive: true });
for (const [name, d] of Object.entries(diagrams)) {
  writeFileSync(
    join(OUT, 'excalidraw', `${name}.excalidraw`),
    JSON.stringify(d.toExcalidraw(), null, 2),
  );
  writeFileSync(join(OUT, 'img', `${name}.svg`), d.toSvg());
}

// HTML pages for PDF export (one diagram per landscape page)
const page = (
  names,
  title,
) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>@page { size: A4 landscape; margin: 8mm; } body { margin: 0; }
.p { page-break-after: always; height: 190mm; display: flex; align-items: center; justify-content: center; }
.p:last-child { page-break-after: auto; } img { max-width: 100%; max-height: 100%; }</style></head><body>
${names.map((n) => `<div class="p"><img src="img/${n}.svg"></div>`).join('\n')}
</body></html>`;
const names = Object.keys(diagrams);
writeFileSync(
  join(OUT, '_event-storming.html'),
  page(
    names.filter((n) => n.includes('event-storming')),
    'Event Storming',
  ),
);
writeFileSync(
  join(OUT, '_diagramas.html'),
  page(
    names.filter((n) => !n.includes('event-storming')),
    'Diagramas',
  ),
);
console.log(`Generated ${names.length} diagrams`);
