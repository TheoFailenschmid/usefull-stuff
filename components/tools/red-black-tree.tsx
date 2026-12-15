"use client"

import {
  IconArrowBackUp,
  IconChevronLeft,
  IconChevronRight,
  IconPlayerSkipForward,
} from "@tabler/icons-react"
import { useMemo, useState } from "react"
import {
  INITIAL_STEP,
  checkProperties,
  deleteSteps,
  hasKey,
  insertSteps,
  type Mark,
  type SnapNode,
  type Step,
  type Tone,
} from "@/lib/rb-tree"
import {
  LEFT_ROTATE,
  PSEUDOCODE,
  mirrorText,
  type ProcId,
  type Pseudocode,
} from "@/lib/rb-pseudocode"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "../ui/alert"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { ButtonGroup } from "../ui/button-group"
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card"
import { Checkbox } from "../ui/checkbox"
import { Field, FieldDescription, FieldLabel } from "../ui/field"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Separator } from "../ui/separator"

type Entry = Step & { opId: number }

// ---------------------------------------------------------------------------
// Tree rendering
// ---------------------------------------------------------------------------

const NODE_W = 48
const NIL_W = 22
const V_GAP = 72
const TOP = 36
const R = 18

const TONE_COLOR: Record<Tone, string> = {
  focus: "#eab308",
  relative: "#38bdf8",
  pivot: "#34d399",
}

type Pos = {
  node: SnapNode
  x: number
  y: number
  parent?: Pos
}

function layoutTree(root: SnapNode) {
  let cursor = 12
  let maxDepth = 0
  const out: Pos[] = []

  const go = (n: SnapNode, depth: number, parent?: Pos) => {
    maxDepth = Math.max(maxDepth, depth)
    const pos: Pos = { node: n, x: 0, y: TOP + depth * V_GAP, parent }
    out.push(pos)
    if (n.key === null) {
      pos.x = cursor + NIL_W / 2
      cursor += NIL_W
      return
    }
    go(n.left!, depth + 1, pos)
    pos.x = cursor + NODE_W / 2
    cursor += NODE_W
    go(n.right!, depth + 1, pos)
  }
  go(root, 0)

  return {
    nodes: out,
    width: Math.max(cursor + 12, 320),
    height: TOP + maxDepth * V_GAP + 44,
  }
}

function TreeView({
  tree,
  marks,
  recolored,
}: {
  tree: SnapNode
  marks: Mark[]
  recolored: Set<string>
}) {
  const { nodes, width, height } = useMemo(() => layoutTree(tree), [tree])
  const markMap = useMemo(() => new Map(marks.map((m) => [m.id, m])), [marks])

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block"
      role="img"
      aria-label="Red-black tree"
    >
      {/* edges */}
      {nodes
        .filter((p) => p.parent)
        .map((p) => (
          <line
            key={`e-${p.node.id}`}
            x1={p.parent!.x}
            y1={p.parent!.y}
            x2={p.x}
            y2={p.y}
            className="stroke-muted-foreground/50"
            strokeWidth={1.5}
          />
        ))}

      {nodes.map((p) => {
        const { node } = p
        const mark = markMap.get(node.id)
        const isNil = node.key === null
        const isRed = node.color === "red"
        const ring = mark ? TONE_COLOR[mark.tone] : undefined
        const changed = recolored.has(node.id)

        return (
          <g key={node.id} transform={`translate(${p.x} ${p.y})`}>
            {changed && !isNil && (
              <circle
                r={R + 9}
                fill="none"
                stroke="#f97316"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
            )}
            {isNil ? (
              <>
                {mark && (
                  <rect
                    x={-10}
                    y={-10}
                    width={20}
                    height={20}
                    rx={4}
                    fill="none"
                    stroke={ring}
                    strokeWidth={3}
                  />
                )}
                <rect
                  x={-6}
                  y={-6}
                  width={12}
                  height={12}
                  rx={2}
                  className="fill-neutral-900 stroke-neutral-500 dark:fill-neutral-950"
                  strokeWidth={1}
                />
                {mark?.extraBlack && (
                  <rect
                    x={-3}
                    y={-3}
                    width={6}
                    height={6}
                    fill="none"
                    stroke="white"
                    strokeWidth={1.5}
                  />
                )}
              </>
            ) : (
              <>
                {mark && (
                  <circle
                    r={R + 4}
                    fill="none"
                    stroke={ring}
                    strokeWidth={3.5}
                  />
                )}
                <circle
                  r={R}
                  strokeWidth={1.5}
                  className={cn(
                    "transition-colors duration-300",
                    isRed
                      ? "fill-red-600 stroke-red-800"
                      : "fill-neutral-900 stroke-neutral-500 dark:fill-neutral-950"
                  )}
                />
                {mark?.extraBlack && (
                  <circle
                    r={R - 5}
                    fill="none"
                    stroke="white"
                    strokeWidth={2}
                  />
                )}
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="pointer-events-none fill-white text-[13px] font-semibold select-none"
                >
                  {node.key}
                </text>
              </>
            )}
            {mark && (
              <text
                y={isNil ? 24 : R + 17}
                textAnchor="middle"
                className="pointer-events-none stroke-background text-[11px] font-semibold select-none"
                style={{ fill: ring, paintOrder: "stroke", strokeWidth: 4 }}
              >
                {mark.labels.join(", ")}
                {mark.extraBlack ? " (+●)" : ""}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function Legend() {
  const item = (color: string, label: string) => (
    <span className="flex items-center gap-1.5">
      <span
        className="inline-block size-3 rounded-full border-2"
        style={{ borderColor: color }}
      />
      {label}
    </span>
  )
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {item(TONE_COLOR.focus, "current node (z / x)")}
      {item(TONE_COLOR.relative, "related node")}
      {item(TONE_COLOR.pivot, "rotated nodes")}
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-3 rounded-full border-2 border-dashed border-orange-500" />
        recoloured in this step
      </span>
      <span className="flex items-center gap-1.5">
        <span className="relative inline-block size-3.5 rounded-full border border-neutral-500 bg-neutral-900">
          <span className="absolute inset-0.5 rounded-full border border-white" />
        </span>
        extra black (double black)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-2.5 rounded-xs border border-neutral-500 bg-neutral-900" />
        nil leaf (black)
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pseudocode
// ---------------------------------------------------------------------------

function PseudoBlock({
  code,
  active,
  lines,
  mirrored,
}: {
  code: Pseudocode
  active: boolean
  lines: number[]
  mirrored: boolean
}) {
  return (
    <div
      className={cn(
        "border transition-colors",
        active ? "border-yellow-500/70" : "opacity-70"
      )}
    >
      <div className="flex items-center justify-between bg-muted px-3 py-1.5 text-sm font-semibold">
        <span className="font-mono">{code.signature}</span>
        {active && mirrored && (
          <Badge variant="outline" className="rounded-none text-[10px]">
            mirrored: left ↔ right
          </Badge>
        )}
      </div>
      <div className="overflow-x-auto py-1 font-mono text-[13px] leading-6 [font-variant-ligatures:none]">
        {code.lines.map((line, i) => {
          const n = i + 1
          const isActive = active && lines.includes(n)
          const text =
            mirrored && !line.fixed ? mirrorText(line.text) : line.text
          return (
            <div
              key={n}
              className={cn(
                "flex gap-3 px-3 whitespace-pre",
                isActive &&
                  "bg-yellow-200 font-semibold text-yellow-950 dark:bg-yellow-800 dark:text-white"
              )}
            >
              <span className="w-5 shrink-0 text-right text-muted-foreground select-none">
                {n}
              </span>
              <span style={{ paddingLeft: `${line.indent * 1.25}rem` }}>
                {text}
                {line.comment && (
                  <span
                    className={cn(
                      "ml-3 font-normal italic",
                      isActive ? "opacity-80" : "text-muted-foreground"
                    )}
                  >
                    {"// "}
                    {line.comment}
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const PROC_ORDER: Record<"insert" | "delete", ProcId[]> = {
  insert: ["RBInsert", "RBInsertFixup"],
  delete: ["Search", "RBDelete", "RBDeleteFixup"],
}

// ---------------------------------------------------------------------------
// Tool
// ---------------------------------------------------------------------------

const PROPERTY_LABELS: Record<string, string> = {
  E1: "every node red or black",
  E2: "root is black",
  E3: "all leaves (nil) are black",
  E4: "red node has only black children",
  E5: "same black count on all root-leaf paths",
}

function parseKeys(input: string): number[] | null {
  const parts = input
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  const nums = parts.map(Number)
  if (nums.some((n) => !Number.isInteger(n) || Math.abs(n) > 9999)) return null
  return nums
}

const RedBlackTreeTool = () => {
  const [entries, setEntries] = useState<Entry[]>([
    { ...INITIAL_STEP, opId: 0 },
  ])
  const [index, setIndex] = useState(0)
  const [input, setInput] = useState("")
  const [instant, setInstant] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const step = entries[index]
  const prev = index > 0 ? entries[index - 1] : null

  const recolored = useMemo(() => {
    const set = new Set<string>()
    if (!prev) return set
    const colors = new Map<string, string>()
    const collect = (n: SnapNode | null) => {
      if (!n || n.key === null) return
      colors.set(n.id, n.color)
      collect(n.left)
      collect(n.right)
    }
    collect(prev.tree)
    const check = (n: SnapNode | null) => {
      if (!n || n.key === null) return
      const c = colors.get(n.id)
      if (c !== undefined && c !== n.color) set.add(n.id)
      check(n.left)
      check(n.right)
    }
    check(step.tree)
    return set
  }, [prev, step])

  const properties = useMemo(() => checkProperties(step.tree), [step.tree])

  const lastEntry = entries[entries.length - 1]
  const finalTree = lastEntry.tree

  const apply = (kind: "insert" | "delete") => {
    const keys = parseKeys(input)
    if (!keys) {
      setError(
        "Please enter one or more integers (|key| ≤ 9999), separated by commas or spaces."
      )
      return
    }

    let tree = finalTree
    let opId = lastEntry.opId
    const added: Entry[] = []
    const skipped: number[] = []
    for (const key of keys) {
      if (kind === "insert" && hasKey(tree, key)) {
        skipped.push(key)
        continue
      }
      const steps =
        kind === "insert" ? insertSteps(tree, key) : deleteSteps(tree, key)
      if (steps.length === 0) continue
      opId++
      added.push(...steps.map((s) => ({ ...s, opId })))
      tree = steps[steps.length - 1].tree
    }

    if (added.length === 0) {
      setError(
        skipped.length > 0
          ? `Key${skipped.length > 1 ? "s" : ""} ${skipped.join(", ")} already in the tree (keys must be unique).`
          : "Nothing to do."
      )
      return
    }

    setError(
      skipped.length > 0
        ? `Skipped duplicate key${skipped.length > 1 ? "s" : ""}: ${skipped.join(", ")}.`
        : null
    )
    setEntries([...entries, ...added])
    setIndex(instant ? entries.length + added.length - 1 : entries.length)
    setInput("")
  }

  const reset = () => {
    setEntries([{ ...INITIAL_STEP, opId: 0 }])
    setIndex(0)
    setError(null)
  }

  const finishOperation = () => {
    let i = index
    while (i + 1 < entries.length && entries[i + 1].opId === step.opId) i++
    setIndex(i)
  }

  const procs = PROC_ORDER[step.op === "delete" ? "delete" : "insert"]
  const opEnd = (() => {
    let i = index
    while (i + 1 < entries.length && entries[i + 1].opId === step.opId) i++
    return i
  })()
  const opStart = (() => {
    let i = index
    while (i - 1 >= 0 && entries[i - 1].opId === step.opId) i--
    return i
  })()

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <Field className="sm:max-w-sm">
          <FieldLabel htmlFor="rb-key">Key(s)</FieldLabel>
          <Input
            id="rb-key"
            placeholder="e.g. 41 or 10, 20, 30"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") apply("insert")
            }}
          />
          <FieldDescription>
            Integers, several can be separated by commas (Enter = push).
          </FieldDescription>
        </Field>
        <ButtonGroup className="gap-2">
          <Button onClick={() => apply("insert")}>Push (insert)</Button>
          <Button variant="secondary" onClick={() => apply("delete")}>
            Pop (delete)
          </Button>
          <Button variant="outline" onClick={reset}>
            <IconArrowBackUp /> Reset
          </Button>
        </ButtonGroup>
        <div className="flex items-center gap-2 pb-2">
          <Checkbox
            id="rb-instant"
            checked={instant}
            onCheckedChange={(v) => setInstant(v === true)}
          />
          <Label htmlFor="rb-instant" className="text-sm">
            Jump to result (skip steps)
          </Label>
        </div>
      </div>
      {error && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      <Separator className="my-6" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ButtonGroup className="gap-2">
          <Button
            variant="outline"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            <IconChevronLeft /> Previous step
          </Button>
          <Button
            disabled={index >= entries.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Next step <IconChevronRight />
          </Button>
          <Button
            variant="outline"
            disabled={index >= opEnd}
            onClick={finishOperation}
          >
            <IconPlayerSkipForward /> Finish operation
          </Button>
        </ButtonGroup>
        <div className="ml-2 text-sm text-muted-foreground">
          Step {index} / {entries.length - 1}
          {step.op !== "init" && (
            <>
              {" "}
              · {step.opLabel}: step {index - opStart + 1} /{" "}
              {opEnd - opStart + 1}
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {step.opLabel}
                {step.caseTag && (
                  <Badge className="rounded-none bg-blue-400">
                    {step.caseTag}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="overflow-x-auto">
                <TreeView
                  tree={step.tree}
                  marks={step.marks}
                  recolored={recolored}
                />
              </div>
              <Legend />
            </CardContent>
          </Card>

          <Alert>
            <AlertTitle className="flex flex-wrap items-center gap-2">
              {step.title}
            </AlertTitle>
            <AlertDescription className="mt-1">
              <p className="leading-relaxed">{step.text}</p>
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {Object.entries(properties).map(([key, ok]) => (
                  <li
                    key={key}
                    className={cn(
                      "flex gap-2",
                      ok
                        ? "text-green-700 dark:text-green-300"
                        : "font-semibold text-red-700 dark:text-red-300"
                    )}
                  >
                    <span className="w-4 shrink-0">{ok ? "✓" : "✗"}</span>
                    <span>
                      <span className="font-mono">{key}</span>:{" "}
                      {PROPERTY_LABELS[key]}
                    </span>
                  </li>
                ))}
              </ul>
              {step.marks.some((m) => m.extraBlack) && !properties.E5 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  The extra black of x is not counted in the colours, which is
                  why E5 is off by one on some paths.
                </p>
              )}
            </AlertDescription>
          </Alert>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          {procs.map((proc) => (
            <PseudoBlock
              key={proc}
              code={PSEUDOCODE[proc]}
              active={step.proc === proc}
              lines={step.lines}
              mirrored={step.mirrored && step.proc === proc}
            />
          ))}
          <Accordion type="single" collapsible className="border px-4">
            <AccordionItem value="rotate">
              <AccordionTrigger>Rotations (reference)</AccordionTrigger>
              <AccordionContent>
                <PseudoBlock
                  code={LEFT_ROTATE}
                  active={false}
                  lines={[]}
                  mirrored={false}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  RightRotate is the same with left and right swapped.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>
    </div>
  )
}

export default RedBlackTreeTool
