import { memo, useMemo, useState, type CSSProperties } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { cn } from "@/lib/utils";
import { useTheme } from "@/context/ThemeContext";
import {
  BODY_PADDING,
  DOMAINS,
  HEADER_HEIGHT,
  NODE_WIDTH,
  RELATIONS,
  TABLES,
  accentOf,
  nodeHeight,
  type Domain,
  type DomainId,
  type ErField,
  type FieldKey,
  type Side,
} from "./erData";

// Diagrama entidad-relación del modelo de datos, dibujado con React Flow.
// Las tablas están agrupadas por dominio y colocadas a mano (ver erData.ts).

// ---------------------------------------------------------------- nodos ----

type TableData = {
  name: string;
  domain: DomainId;
  fields: ErField[];
  /** true cuando otra tabla está resaltada y esta no es vecina. */
  dim: boolean;
  /** true cuando la tabla es la resaltada o una vecina directa. */
  active: boolean;
};
type TableNode = Node<TableData, "table">;

type ClusterData = { label: string; domain: DomainId };
type ClusterNode = Node<ClusterData, "cluster">;

type ErNode = TableNode | ClusterNode;

const KEY_STYLES: Record<FieldKey, string> = {
  PK: "bg-primary/10 text-primary border-primary/30",
  FK: "bg-muted text-muted-foreground border-border",
  UK: "bg-transparent text-muted-foreground border-border border-dashed",
};

function KeyBadge({ kind }: { kind: FieldKey }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 w-[22px] shrink-0 items-center justify-center rounded border font-mono text-[9px] leading-none font-semibold",
        KEY_STYLES[kind],
      )}
    >
      {kind}
    </span>
  );
}

const SIDES: { id: Side; position: Position; style?: CSSProperties }[] = [
  { id: "t", position: Position.Top },
  { id: "b", position: Position.Bottom },
  { id: "l", position: Position.Left },
  { id: "r", position: Position.Right },
  { id: "l-a", position: Position.Left, style: { top: "25%" } },
  { id: "l-b", position: Position.Left, style: { top: "75%" } },
  { id: "r-a", position: Position.Right, style: { top: "25%" } },
  { id: "r-b", position: Position.Right, style: { top: "75%" } },
];

const TableCard = memo(function TableCard({ data }: NodeProps<TableNode>) {
  const domain = DOMAINS[data.domain];
  const accent = accentOf(domain);
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition-[opacity,box-shadow,border-color] duration-200",
        data.dim && "opacity-35",
        data.active && "shadow-md",
      )}
      style={{
        width: NODE_WIDTH,
        borderColor: data.active
          ? accent
          : "color-mix(in oklab, var(--border) 100%, transparent)",
      }}
    >
      {SIDES.map((side) => (
        <Handle
          key={side.id}
          id={side.id}
          type="source"
          position={side.position}
          style={side.style}
          isConnectable={false}
          className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent"
        />
      ))}
      <div
        className="flex items-center gap-2 border-b px-3"
        style={{
          height: HEADER_HEIGHT,
          background: `color-mix(in oklab, ${accent} 14%, var(--card))`,
        }}
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full"
          style={{ background: accent }}
        />
        <span className="truncate font-mono text-[13px] font-semibold text-foreground">
          {data.name}
        </span>
      </div>
      <ul style={{ paddingBlock: BODY_PADDING / 2 }}>
        {data.fields.map((field) => (
          <li
            key={field.name}
            className="flex h-6 items-center gap-2 px-3 text-[12px]"
          >
            {field.key ? (
              <KeyBadge kind={field.key} />
            ) : (
              <span className="w-[22px] shrink-0" aria-hidden="true" />
            )}
            <span
              className={cn(
                "truncate text-foreground",
                field.key === "PK" && "font-medium",
              )}
            >
              {field.name}
            </span>
            <span className="ml-auto shrink-0 pl-2 font-mono text-[11px] text-muted-foreground">
              {field.type}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});

/** Panel de fondo de un dominio: rectángulo tintado con su nombre. */
const ClusterPanel = memo(function ClusterPanel({
  data,
  width,
  height,
}: NodeProps<ClusterNode>) {
  const domain = DOMAINS[data.domain];
  const accent = accentOf(domain);
  return (
    <div
      className="pointer-events-none rounded-3xl border"
      style={{
        width,
        height,
        background: `color-mix(in oklab, ${accent} 5%, transparent)`,
        borderColor: `color-mix(in oklab, ${accent} 24%, transparent)`,
      }}
    >
      <div className="flex items-center gap-2 px-5 pt-4">
        <span
          aria-hidden="true"
          className="size-2.5 rounded-full"
          style={{ background: accent }}
        />
        <span className="text-[13px] font-medium tracking-tight text-foreground/80">
          {data.label}
        </span>
      </div>
    </div>
  );
});

// --------------------------------------------------------------- aristas ----

type EdgeState = "idle" | "active" | "dim";
type RelationData = {
  label: string;
  card: string;
  step: number;
  offset: number;
  labelDy: number;
  state: EdgeState;
};
type RelationEdge = Edge<RelationData, "relation">;

const RelationLine = memo(function RelationLine({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<RelationEdge>) {
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
    offset: data?.offset ?? 20,
    stepPosition: data?.step ?? 0.5,
  });
  const state = data?.state ?? "idle";
  const labelShift = data?.labelDy ?? 0;
  return (
    <>
      <BaseEdge
        path={path}
        interactionWidth={0}
        style={{
          stroke:
            state === "active"
              ? "var(--foreground)"
              : "var(--muted-foreground)",
          strokeWidth: state === "active" ? 2 : 1.25,
          opacity: state === "dim" ? 0.12 : state === "active" ? 1 : 0.5,
          transition: "opacity 200ms, stroke-width 200ms",
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={cn(
            "pointer-events-none absolute flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-[11px] leading-4 text-muted-foreground transition-[opacity,border-color,color] duration-200",
            state === "dim" && "opacity-15",
            state === "active" && "border-foreground/50 text-foreground",
          )}
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + labelShift}px)`,
          }}
        >
          <span>{data?.label}</span>
          <span className="font-mono text-[10px] opacity-70">{data?.card}</span>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

const nodeTypes = { table: TableCard, cluster: ClusterPanel };
const edgeTypes = { relation: RelationLine };

// ------------------------------------------------------- datos derivados ----

const TABLE_BY_ID = new Map(TABLES.map((t) => [t.id, t]));
const CLUSTER_PADDING = 28;
const CLUSTER_TOP = 48;

/** Rectángulos de dominio: caja que envuelve a las tablas de cada dominio. */
function buildClusters(): ClusterNode[] {
  const clusters: ClusterNode[] = [];
  for (const domain of Object.values(DOMAINS)) {
    const members = TABLES.filter((t) => t.domain === domain.id);
    if (members.length === 0) continue;
    const minX = Math.min(...members.map((t) => t.x));
    const minY = Math.min(...members.map((t) => t.y));
    const maxX = Math.max(...members.map((t) => t.x + NODE_WIDTH));
    const maxY = Math.max(
      ...members.map((t) => t.y + nodeHeight(t.fields.length)),
    );
    const width = maxX - minX + CLUSTER_PADDING * 2;
    const height = maxY - minY + CLUSTER_TOP + CLUSTER_PADDING;
    clusters.push({
      id: `cluster-${domain.id}`,
      type: "cluster",
      position: { x: minX - CLUSTER_PADDING, y: minY - CLUSTER_TOP },
      data: { label: domain.label, domain: domain.id },
      width,
      height,
      zIndex: -1,
      draggable: false,
      selectable: false,
      focusable: false,
    });
  }
  return clusters;
}

const CLUSTERS = buildClusters();

/** Vecinas directas de cada tabla (para resaltar al pasar el cursor). */
const NEIGHBORS = new Map<string, Set<string>>();
for (const rel of RELATIONS) {
  for (const [a, b] of [
    [rel.from, rel.to],
    [rel.to, rel.from],
  ] as const) {
    if (!NEIGHBORS.has(a)) NEIGHBORS.set(a, new Set());
    NEIGHBORS.get(a)?.add(b);
  }
}

// -------------------------------------------------------------- leyenda ----

const LEGEND_DOMAINS: Domain[] = Object.values(DOMAINS);

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t bg-card px-3 py-2 text-[11px] text-muted-foreground">
      {LEGEND_DOMAINS.map((domain) => (
        <span key={domain.id} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2 rounded-full"
            style={{ background: accentOf(domain) }}
          />
          {domain.label}
        </span>
      ))}
      <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5">
          <KeyBadge kind="PK" /> primaria
        </span>
        <span className="flex items-center gap-1.5">
          <KeyBadge kind="FK" /> foránea
        </span>
        <span className="flex items-center gap-1.5">
          <KeyBadge kind="UK" /> única
        </span>
        <span className="font-mono text-[10px]">1:1 · 1:N</span>
      </span>
    </div>
  );
}

// ------------------------------------------------------------ componente ----

export function ErDiagram({ className }: { className?: string }) {
  const { mode } = useTheme();
  const [hovered, setHovered] = useState<string | null>(null);

  const nodes = useMemo<ErNode[]>(() => {
    const neighbors = hovered ? NEIGHBORS.get(hovered) : undefined;
    const tables: TableNode[] = TABLES.map((table) => {
      const active =
        hovered !== null &&
        (table.id === hovered || !!neighbors?.has(table.id));
      return {
        id: table.id,
        type: "table",
        position: { x: table.x, y: table.y },
        data: {
          name: table.id,
          domain: table.domain,
          fields: table.fields,
          active,
          dim: hovered !== null && !active,
        },
        draggable: false,
        selectable: false,
      };
    });
    return [...CLUSTERS, ...tables];
  }, [hovered]);

  const edges = useMemo<RelationEdge[]>(
    () =>
      RELATIONS.map((rel) => {
        const connected =
          hovered !== null && (rel.from === hovered || rel.to === hovered);
        return {
          id: `${rel.from}-${rel.to}-${rel.label}`,
          type: "relation",
          source: rel.from,
          target: rel.to,
          sourceHandle: rel.fromSide,
          targetHandle: rel.toSide,
          selectable: false,
          focusable: false,
          zIndex: connected ? 10 : 0,
          style: { pointerEvents: "none" },
          data: {
            label: rel.label,
            card: rel.card,
            step: rel.step ?? 0.5,
            offset: rel.offset ?? 20,
            labelDy: rel.labelDy ?? 0,
            state: hovered === null ? "idle" : connected ? "active" : "dim",
          },
        };
      }),
    [hovered],
  );

  return (
    <div className={cn("flex h-full w-full flex-col", className)}>
      <div
        className="min-h-0 flex-1"
        role="img"
        aria-label="Diagrama entidad-relación del modelo de datos, agrupado por dominio. Usa la rueda para acercar y arrastra para desplazar."
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          colorMode={mode}
          connectionMode={ConnectionMode.Loose}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          onNodeMouseEnter={(_, node) => {
            if (TABLE_BY_ID.has(node.id)) setHovered(node.id);
          }}
          onNodeMouseLeave={() => setHovered(null)}
          fitView
          fitViewOptions={{ padding: 0.04 }}
          minZoom={0.2}
          maxZoom={1.75}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={22}
            size={1.5}
            className="!bg-muted/25"
          />
          <Controls
            showInteractive={false}
            className="!rounded-lg !border !border-border !bg-background !shadow-sm [&>button]:!border-border [&>button]:!bg-background [&>button]:!fill-muted-foreground hover:[&>button]:!bg-muted"
          />
        </ReactFlow>
      </div>
      <Legend />
    </div>
  );
}
