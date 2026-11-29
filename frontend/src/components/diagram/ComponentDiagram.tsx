// Diagrama de componentes UML 2 del sistema completo. Se mantiene a mano, igual
// que el diagrama entidad-relación de DiagramPage: es la documentación viva de
// la arquitectura (qué componentes hay, qué interfaz provee cada uno y qué
// interfaz requiere). Dibujado con SVG nativo porque Mermaid no tiene notación
// de componentes (bola y copa, puertos, subsistemas).
//
// Convenciones del dibujo:
//   - rectángulo con el icono de dos pestañas = «component»
//   - caja punteada que agrupa          = «subsystem»
//   - bola (círculo)                    = interfaz PROVISTA
//   - copa (medio círculo)              = interfaz REQUERIDA
//   - cuadrado en el borde              = puerto del subsistema
//   - flecha de puntos                  = dependencia

const ACCENT = "var(--primary)";

type CmpProps = {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  lines?: string[];
  stereotype?: string;
  /** Resalta el componente con el color de marca. */
  hot?: boolean;
  /** Borde discontinuo para componentes fuera de nuestro control. */
  external?: boolean;
  icon?: boolean;
};

/** Un «component» de UML: rectángulo con el icono de dos pestañas. */
function Cmp({
  x,
  y,
  w,
  h,
  name,
  lines = [],
  stereotype,
  hot = false,
  external = false,
  icon = true,
}: CmpProps) {
  const top = stereotype ? y + 34 : y + 20;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        fill="var(--card)"
        stroke={hot ? ACCENT : "currentColor"}
        strokeWidth={hot ? 1.4 : 1.1}
        strokeOpacity={hot ? 1 : 0.45}
        strokeDasharray={external ? "4 3" : undefined}
      />
      {icon && <use href="#umlIcon" x={x + w - 24} y={y + 6} />}
      {stereotype && (
        <text
          x={x + 12}
          y={y + 18}
          fontSize={9.5}
          fontWeight={500}
          fillOpacity={0.6}
          letterSpacing="0.06em"
        >
          {stereotype}
        </text>
      )}
      <text x={x + 12} y={top} fontSize={12.5} fontWeight={600}>
        {name}
      </text>
      {lines.map((line, index) => (
        <text
          key={line}
          x={x + 12}
          y={top + 15 + index * 12}
          fontSize={10}
          fillOpacity={0.62}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

/** Caja de agrupación: «subsystem» exterior (sólida) o interior (punteada). */
function Subsystem({
  x,
  y,
  w,
  h,
  label,
  name,
  dashed = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  name?: string;
  dashed?: boolean;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={dashed ? 6 : 9}
        fill={dashed ? "none" : "var(--muted)"}
        fillOpacity={dashed ? 0 : 0.45}
        stroke="currentColor"
        strokeWidth={dashed ? 1.1 : 1.6}
        strokeOpacity={dashed ? 0.35 : 0.5}
        strokeDasharray={dashed ? "5 4" : undefined}
      />
      <text
        x={x + (dashed ? 12 : 16)}
        y={y + 20}
        fontSize={9.5}
        fontWeight={500}
        fillOpacity={0.6}
        letterSpacing="0.06em"
      >
        {label}
      </text>
      {name && (
        <text x={x + 16} y={y + 38} fontSize={12.5} fontWeight={600}>
          {name}
        </text>
      )}
    </g>
  );
}

/** Interfaz PROVISTA: la bola al final del tallo. */
function Ball({ cx, cy }: { cx: number; cy: number }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={6}
      fill="var(--card)"
      stroke={ACCENT}
      strokeWidth={1.5}
    />
  );
}

/** Interfaz REQUERIDA: la copa que abraza la bola. `side` es hacia dónde abre. */
function Socket({
  cx,
  cy,
  side = "left",
}: {
  cx: number;
  cy: number;
  side?: "left" | "right";
}) {
  const sweep = side === "left" ? 0 : 1;
  return (
    <path
      d={`M ${cx} ${cy - 12} A 12 12 0 0 ${sweep} ${cx} ${cy + 12}`}
      fill="none"
      stroke={ACCENT}
      strokeWidth={1.5}
    />
  );
}

/** Puerto: el cuadrado sobre el borde del subsistema. */
function Port({ cx, cy }: { cx: number; cy: number }) {
  return (
    <rect
      x={cx - 4}
      y={cy - 4}
      width={8}
      height={8}
      fill="var(--card)"
      stroke={ACCENT}
      strokeWidth={1.4}
    />
  );
}

/** Tramo del conector de ensamblaje (línea roja). */
function Wire({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={ACCENT} strokeWidth={1.5} />;
}

/** Dependencia: flecha de puntos con punta abierta. */
function Dep({ d }: { d: string }) {
  return (
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.2}
      strokeOpacity={0.55}
      strokeDasharray="5 4"
      markerEnd="url(#umlArrow)"
    />
  );
}

function IfLabel({
  x,
  y,
  anchor = "end",
  children,
}: {
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
  children: string;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={10}
      fontWeight={500}
      fill={ACCENT}
      textAnchor={anchor}
    >
      {children}
    </text>
  );
}

export function ComponentDiagram() {
  return (
    <svg
      viewBox="0 0 1320 800"
      width={1320}
      height={800}
      fontFamily="inherit"
      fill="currentColor"
      className="text-foreground"
      role="img"
      aria-label="Diagrama de componentes del sistema. El panel del navegador requiere tres interfaces de la API: API REST con Bearer JWT, el stream SSE de ejecuciones y el rastreo público. La API Express agrupa App HTTP, middleware de acceso, validación Zod, los módulos MVC, el motor de automatizaciones, Prisma Client y el mailer; provee además un webhook público y requiere PostgreSQL, Gemini, Vercel Blob y Resend."
    >
      <defs>
        <marker
          id="umlArrow"
          viewBox="0 0 10 10"
          refX={9.4}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto-start-reverse"
        >
          <path
            d="M0.6,0.8 L9.2,5 L0.6,9.2"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            strokeOpacity={0.75}
          />
        </marker>
        <g id="umlIcon">
          <rect
            x={0}
            y={2}
            width={15}
            height={11}
            rx={1}
            fill="var(--card)"
            stroke="currentColor"
            strokeWidth={1}
            strokeOpacity={0.5}
          />
          <rect
            x={-4}
            y={4}
            width={8}
            height={3}
            fill="var(--card)"
            stroke="currentColor"
            strokeWidth={1}
            strokeOpacity={0.5}
          />
          <rect
            x={-4}
            y={8.5}
            width={8}
            height={3}
            fill="var(--card)"
            stroke="currentColor"
            strokeWidth={1}
            strokeOpacity={0.5}
          />
        </g>
      </defs>

      {/* ───────────── Navegador ───────────── */}
      <Subsystem
        x={16}
        y={60}
        w={300}
        h={516}
        label="«subsystem» NAVEGADOR"
        name="Panel Dr Logistics"
      />
      <Subsystem
        x={32}
        y={112}
        w={268}
        h={196}
        label="«subsystem» VISTAS"
        dashed
      />
      <Cmp
        x={44}
        y={140}
        w={244}
        h={46}
        name="Panel admin"
        lines={["Dashboard · CRUDs · Pipeline · Reportes"]}
      />
      <Cmp
        x={44}
        y={194}
        w={244}
        h={46}
        name="Editor de flujos"
        lines={["React Flow · lienzo vertical"]}
      />
      <Cmp
        x={44}
        y={248}
        w={244}
        h={46}
        name="Editor de email"
        lines={["TipTap · plantillas"]}
      />
      <Cmp
        x={32}
        y={324}
        w={268}
        h={44}
        name="Contextos"
        lines={["Auth · Agencia activa · Tema"]}
      />
      <Cmp
        x={32}
        y={384}
        w={268}
        h={52}
        name="Cliente API"
        lines={["api.ts · fetch + cabecera Bearer", "corta la sesión ante 401/403"]}
        hot
      />
      <Cmp
        x={32}
        y={452}
        w={268}
        h={42}
        stereotype="«artifact»"
        name="Sesión JWT · localStorage"
        icon={false}
      />
      <Cmp
        x={32}
        y={510}
        w={268}
        h={48}
        name="Páginas públicas"
        lines={["Login · Rastreo · Verificar · Reset"]}
      />
      <Dep d="M166 308 L166 322" />
      <Dep d="M166 368 L166 382" />
      <Dep d="M166 436 L166 450" />

      {/* ───────────── Servidor API ───────────── */}
      <Subsystem
        x={500}
        y={60}
        w={470}
        h={616}
        label="«subsystem» SERVIDOR API · :3000"
        name="Node 20 · Express 5 · TypeScript"
      />
      <Cmp
        x={516}
        y={104}
        w={438}
        h={52}
        name="App HTTP"
        lines={["index.ts · CORS · JSON · morgan · monta 22 routers"]}
      />
      <Cmp
        x={516}
        y={168}
        w={438}
        h={52}
        name="Middleware de acceso"
        lines={["requireAuth · requireAdmin · agencyScope (JWT)"]}
      />
      <Cmp
        x={516}
        y={232}
        w={438}
        h={40}
        name="Validación"
        lines={["Zod · validate(schema)"]}
      />
      <Subsystem
        x={516}
        y={284}
        w={438}
        h={230}
        label="«subsystem» MÓDULOS MVC · rutas → controlador → servicio → repositorio"
        dashed
      />
      <Cmp
        x={528}
        y={318}
        w={200}
        h={54}
        name="Identidad"
        lines={["Auth · Users · Roles", "Memberships · Audit"]}
        icon={false}
      />
      <Cmp
        x={740}
        y={318}
        w={200}
        h={54}
        name="Operación"
        lines={["Agencies · Orders", "Packages · Tracking"]}
        icon={false}
      />
      <Cmp
        x={528}
        y={382}
        w={200}
        h={54}
        name="CRM"
        lines={["Contactos · Tags · SmartLists", "ClientNotes · Notifications"]}
        icon={false}
      />
      <Cmp
        x={740}
        y={382}
        w={200}
        h={54}
        name="Cobros y ajustes"
        lines={["Payments · Config", "PipelineStages"]}
        icon={false}
      />
      <Cmp
        x={528}
        y={446}
        w={200}
        h={54}
        name="Comunicación"
        lines={["EmailTemplates · EmailDomains", "AI · Uploads"]}
        icon={false}
      />
      <Cmp
        x={740}
        y={446}
        w={200}
        h={54}
        name="Automations"
        lines={["CRUD de flujos · carpetas", "disparo manual de prueba"]}
        icon={false}
      />
      <Cmp
        x={594}
        y={532}
        w={320}
        h={56}
        name="Motor de automatizaciones"
        lines={[
          "grafo · ejecutores · proveedores",
          "scheduler cada 1,5 s · bus en memoria",
        ]}
        hot
      />
      <Cmp
        x={516}
        y={602}
        w={250}
        h={56}
        name="Prisma Client"
        lines={["capa de repositorios", "21 modelos generados"]}
      />
      <Cmp
        x={780}
        y={602}
        w={174}
        h={56}
        name="Mailer"
        lines={["plantilla de marca", "simula sin API key"]}
      />
      <Dep d="M735 156 L735 166" />
      <Dep d="M735 220 L735 230" />
      <Dep d="M735 272 L735 282" />
      <Dep d="M754 514 L754 530" />
      <text x={762} y={527} fontSize={9.5} fillOpacity={0.55}>
        eventos de dominio
      </text>
      <Dep d="M554 514 L554 600" />
      <Dep d="M934 514 L934 600" />
      <Dep d="M654 588 L654 600" />
      <Dep d="M854 588 L854 600" />

      {/* ───────────── Servicios y datos ───────────── */}
      <rect
        x={1050}
        y={60}
        width={254}
        height={720}
        rx={9}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeOpacity={0.3}
        strokeDasharray="7 5"
      />
      <text
        x={1066}
        y={80}
        fontSize={9.5}
        fontWeight={500}
        fillOpacity={0.6}
        letterSpacing="0.06em"
      >
        «environment» SERVICIOS Y DATOS
      </text>
      <Cmp
        x={1066}
        y={104}
        w={222}
        h={52}
        name="Sistema externo"
        lines={["CRM o formulario que dispara el flujo"]}
        external
      />
      <Cmp
        x={1066}
        y={360}
        w={222}
        h={56}
        name="Gemini API"
        lines={["HTTPS · gpt-4o-mini", "redacta emails y flujos"]}
        external
      />
      <Cmp
        x={1066}
        y={440}
        w={222}
        h={56}
        name="Vercel Blob"
        lines={["HTTPS · put()", "fotos de paquetes"]}
        external
      />
      <Cmp
        x={1066}
        y={602}
        w={222}
        h={56}
        name="Resend API"
        lines={["HTTPS · api.resend.com", "correo saliente"]}
        external
      />

      {/* Cilindro «database» */}
      <path
        d="M1066 756 L1066 704 A111 12 0 0 1 1288 704 L1288 756 A111 12 0 0 1 1066 756 Z"
        fill="var(--card)"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeOpacity={0.5}
      />
      <path
        d="M1066 704 A111 12 0 0 0 1288 704"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeOpacity={0.5}
      />
      <text
        x={1078}
        y={700}
        fontSize={9.5}
        fontWeight={500}
        fillOpacity={0.6}
        letterSpacing="0.06em"
      >
        «database»
      </text>
      <text x={1078} y={727} fontSize={12.5} fontWeight={600}>
        PostgreSQL 17
      </text>
      <text x={1078} y={743} fontSize={10} fillOpacity={0.62}>
        dr_logistics_ca · 21 tablas · 34 migraciones
      </text>

      {/* ───────────── Conectores: navegador ↔ API ───────────── */}
      <Port cx={316} cy={400} />
      <Wire d="M316 400 L380 400 L380 112 L474 112" />
      <Socket cx={486} cy={112} />
      <Ball cx={486} cy={112} />
      <Wire d="M492 112 L500 112" />
      <IfLabel x={468} y={105}>
        API REST · JWT
      </IfLabel>

      <Port cx={316} cy={534} />
      <Wire d="M316 534 L460 534 L460 146 L474 146" />
      <Socket cx={486} cy={146} />
      <Ball cx={486} cy={146} />
      <Wire d="M492 146 L500 146" />
      <IfLabel x={468} y={139}>
        Rastreo público
      </IfLabel>

      <Port cx={316} cy={424} />
      <Wire d="M316 424 L436 424 L436 560 L474 560" />
      <Socket cx={486} cy={560} />
      <Ball cx={486} cy={560} />
      <Wire d="M492 560 L594 560" />
      <IfLabel x={468} y={582}>
        SSE de ejecuciones
      </IfLabel>

      {/* ───────────── Conectores: API ↔ exterior ───────────── */}
      {/* Webhook: lo provee la API, lo requiere el sistema externo. */}
      <Port cx={970} cy={130} />
      <Wire d="M954 130 L1016 130" />
      <Ball cx={1022} cy={130} />
      <Socket cx={1022} cy={130} side="right" />
      <Wire d="M1034 130 L1066 130" />
      <IfLabel x={1022} y={100} anchor="middle">
        Webhook
      </IfLabel>

      <Port cx={970} cy={388} />
      <Wire d="M954 388 L1044 388" />
      <Socket cx={1056} cy={388} />
      <Ball cx={1056} cy={388} />
      <Wire d="M1062 388 L1066 388" />

      <Port cx={970} cy={468} />
      <Wire d="M954 468 L1044 468" />
      <Socket cx={1056} cy={468} />
      <Ball cx={1056} cy={468} />
      <Wire d="M1062 468 L1066 468" />

      <Port cx={970} cy={630} />
      <Wire d="M954 630 L1044 630" />
      <Socket cx={1056} cy={630} />
      <Ball cx={1056} cy={630} />
      <Wire d="M1062 630 L1066 630" />

      <Port cx={970} cy={735} />
      <Wire d="M641 658 L641 735 L1044 735" />
      <Socket cx={1056} cy={735} />
      <Ball cx={1056} cy={735} />
      <Wire d="M1062 735 L1066 735" />
      <IfLabel x={700} y={728} anchor="start">
        SQL · :5432
      </IfLabel>
    </svg>
  );
}

/**
 * El mismo diagrama en PlantUML, para pegarlo en Visual Paradigm, en el informe
 * o en cualquier editor de UML. Lo copia el botón de la cabecera.
 */
export const COMPONENT_PLANTUML = `@startuml dr-logistics-ca
' Diagrama de componentes UML 2 - Dr-Logistics-CA
skinparam componentStyle uml2
skinparam shadowing false
skinparam linetype ortho

node "Navegador" {
  package "Panel Dr Logistics <<subsystem>>" {
    package "Vistas <<subsystem>>" {
      [Panel admin]      as Admin
      [Editor de flujos] as Flows
      [Editor de email]  as Mail
    }
    [Contextos]        as Ctx
    [Cliente API]      as ApiClient
    artifact "Sesion JWT\\n(localStorage)" as Sesion
    [Paginas publicas] as Publicas
    Admin ..> Ctx
    Flows ..> Ctx
    Mail  ..> Ctx
    Ctx   ..> ApiClient
    ApiClient ..> Sesion
  }
}

node "Servidor API :3000" {
  package "API Dr Logistics <<subsystem>>" as API {
    [App HTTP]             as Http
    [Middleware de acceso] as Guard
    [Validacion (Zod)]     as Zod
    package "Modulos MVC <<subsystem>>" as Mod {
      [Identidad]        as M1
      [Operacion]        as M2
      [CRM]              as M3
      [Cobros y ajustes] as M4
      [Comunicacion]     as M5
      [Automations]      as M6
    }
    [Motor de automatizaciones] as Engine
    [Prisma Client]             as Prisma
    [Mailer]                    as Mailer
    Http  ..> Guard
    Guard ..> Zod
    Zod   ..> Mod
    Mod   ..> Engine : eventos de dominio
    Mod   ..> Prisma
    Mod   ..> Mailer
    Engine ..> Prisma
    Engine ..> Mailer
  }
}

database "PostgreSQL 17\\ndr_logistics_ca" as DB
component "Gemini API"      as Gemini  <<external>>
component "Vercel Blob"     as Blob    <<external>>
component "Resend API"      as Resend  <<external>>
component "Sistema externo" as Ext     <<external>>

' Interfaces provistas por la API
interface "API REST (Bearer JWT)"       as IRest
interface "SSE /automations/:id/stream" as ISse
interface "GET /tracking/:code"         as ITrack
interface "POST /hooks/automations/:id" as IHook
Http   -- IRest
Engine -- ISse
Http   -- ITrack
Http   -- IHook
ApiClient ..> IRest  : consume
ApiClient ..> ISse   : escucha
Publicas  ..> ITrack : consulta
Ext       ..> IHook  : dispara

' Interfaces requeridas por la API
interface "SQL :5432"    as ISql
interface "HTTPS resend" as IMail
interface "HTTPS gemini" as IAi
interface "HTTPS blob"   as IBlob
DB     -- ISql
Resend -- IMail
Gemini -- IAi
Blob   -- IBlob
Prisma ..> ISql
Mailer ..> IMail
M5     ..> IAi
M5     ..> IBlob
@enduml`;
