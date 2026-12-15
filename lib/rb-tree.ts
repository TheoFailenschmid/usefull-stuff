import type { ProcId } from "./rb-pseudocode"

export type Color = "red" | "black"

/** Immutable snapshot of a tree. `key === null` marks a (black) nil leaf. */
export type SnapNode = {
  id: string
  key: number | null
  color: Color
  left: SnapNode | null
  right: SnapNode | null
}

export type Tone = "focus" | "relative" | "pivot"

export type Mark = {
  id: string
  labels: string[]
  tone: Tone
  /** Node carries an extra black unit ("double black") during RBDeleteFixup */
  extraBlack?: boolean
}

export type Step = {
  op: "init" | "insert" | "delete"
  opLabel: string
  proc: ProcId | null
  /** 1-based pseudocode lines of `proc` that are executed in this step */
  lines: number[]
  /** show the left/right swapped variant of the pseudocode */
  mirrored: boolean
  title: string
  text: string
  caseTag?: string
  tree: SnapNode
  marks: Mark[]
}

type RB = {
  id: string
  key: number
  color: Color
  left: RB
  right: RB
  p: RB
}

type Side = "left" | "right"

const nilSuffix = (side: Side) => (side === "left" ? "L" : "R")
const other = (side: Side): Side => (side === "left" ? "right" : "left")

export const EMPTY_TREE: SnapNode = {
  id: "nil-root",
  key: null,
  color: "black",
  left: null,
  right: null,
}

export const keyId = (key: number) => `k${key}`

export function hasKey(tree: SnapNode, key: number): boolean {
  let n: SnapNode | null = tree
  while (n && n.key !== null) {
    if (key === n.key) return true
    n = key < n.key ? n.left : n.right
  }
  return false
}

export function countKeys(tree: SnapNode): number {
  if (tree.key === null) return 0
  return (
    1 +
    (tree.left ? countKeys(tree.left) : 0) +
    (tree.right ? countKeys(tree.right) : 0)
  )
}

// ---------------------------------------------------------------------------
// Property checks (E1–E5 of the lecture)
// ---------------------------------------------------------------------------

export type Properties = {
  E1: boolean
  E2: boolean
  E3: boolean
  E4: boolean
  E5: boolean
}

export function checkProperties(tree: SnapNode): Properties {
  const e2 = tree.key === null || tree.color === "black"
  let e4 = true
  let e5 = true

  // returns black height (counting the nil leaf), or -1 when inconsistent
  const walk = (n: SnapNode): number => {
    if (n.key === null) return 1
    const l = walk(n.left!)
    const r = walk(n.right!)
    if (n.color === "red") {
      if (n.left!.color === "red" || n.right!.color === "red") e4 = false
    }
    if (l === -1 || r === -1 || l !== r) {
      e5 = false
      return -1
    }
    return l + (n.color === "black" ? 1 : 0)
  }
  walk(tree)
  return { E1: true, E2: e2, E3: true, E4: e4, E5: e5 }
}

// ---------------------------------------------------------------------------
// Mutable working tree (CLRS style, with shared T.nil sentinel)
// ---------------------------------------------------------------------------

type Ctx = {
  nil: RB
  root: RB
}

function createCtx(snap: SnapNode): Ctx {
  const nil = { id: "nil", key: 0, color: "black" } as RB
  nil.left = nil
  nil.right = nil
  nil.p = nil
  const ctx: Ctx = { nil, root: nil }

  const build = (s: SnapNode | null, parent: RB): RB => {
    if (!s || s.key === null) return nil
    const n: RB = {
      id: s.id,
      key: s.key,
      color: s.color,
      left: nil,
      right: nil,
      p: parent,
    }
    n.left = build(s.left, n)
    n.right = build(s.right, n)
    return n
  }
  ctx.root = build(snap, nil)
  return ctx
}

function snapshot(ctx: Ctx): SnapNode {
  const { nil } = ctx
  const go = (n: RB, nilId: string): SnapNode =>
    n === nil
      ? { id: nilId, key: null, color: "black", left: null, right: null }
      : {
          id: n.id,
          key: n.key,
          color: n.color,
          left: go(n.left, `nil-${n.id}-L`),
          right: go(n.right, `nil-${n.id}-R`),
        }
  return go(ctx.root, "nil-root")
}

function rotate(ctx: Ctx, x: RB, dir: Side) {
  // dir === "left": LeftRotate(x); dir === "right": RightRotate(x)
  const { nil } = ctx
  const o = other(dir)
  const y = x[o]
  x[o] = y[dir]
  if (y[dir] !== nil) y[dir].p = x
  y.p = x.p
  if (x.p === nil) ctx.root = y
  else if (x === x.p[dir]) x.p[dir] = y
  else x.p[o] = y
  y[dir] = x
  x.p = y
}

function transplant(ctx: Ctx, u: RB, v: RB) {
  const { nil } = ctx
  if (u.p === nil) ctx.root = v
  else if (u === u.p.left) u.p.left = v
  else u.p.right = v
  v.p = u.p
}

const childId = (ctx: Ctx, parent: RB, side: Side) =>
  parent[side] === ctx.nil
    ? `nil-${parent.id}-${nilSuffix(side)}`
    : parent[side].id

type MarkInput = [id: string, label: string, tone: Tone]

function buildMarks(inputs: MarkInput[], extraBlackId?: string): Mark[] {
  const map = new Map<string, Mark>()
  for (const [id, label, tone] of inputs) {
    const m = map.get(id)
    if (m) {
      if (!m.labels.includes(label)) m.labels.push(label)
      if (tone === "focus") m.tone = "focus"
    } else {
      map.set(id, { id, labels: [label], tone })
    }
  }
  if (extraBlackId) {
    const m = map.get(extraBlackId)
    if (m) m.extraBlack = true
  }
  return [...map.values()]
}

type EmitArgs = {
  proc: ProcId | null
  lines: number[]
  title: string
  text: string
  marks?: Mark[]
  mirrored?: boolean
  caseTag?: string
}

function createEmitter(ctx: Ctx, op: Step["op"], opLabel: string) {
  const steps: Step[] = []
  const emit = (a: EmitArgs) => {
    steps.push({
      op,
      opLabel,
      proc: a.proc,
      lines: a.lines,
      mirrored: a.mirrored ?? false,
      title: a.title,
      text: a.text,
      caseTag: a.caseTag,
      tree: snapshot(ctx),
      marks: a.marks ?? [],
    })
  }
  return { steps, emit }
}

export const INITIAL_STEP: Step = {
  op: "init",
  opLabel: "Empty tree",
  proc: null,
  lines: [],
  mirrored: false,
  title: "Empty red-black tree",
  text: "Enter a key and use Push (insert) or Pop (delete). Every click on “Next step” executes exactly one step of the algorithm, so you can follow each recolouring and rotation.",
  tree: EMPTY_TREE,
  marks: [],
}

// ---------------------------------------------------------------------------
// Insert
// ---------------------------------------------------------------------------

export function insertSteps(tree: SnapNode, key: number): Step[] {
  if (hasKey(tree, key)) return []
  const ctx = createCtx(tree)
  const { nil } = ctx
  const { steps, emit } = createEmitter(ctx, "insert", `Push ${key}`)

  // --- RBInsert: BST descent
  emit({
    proc: "RBInsert",
    lines: [1, 2],
    title: `Start RBInsert with key ${key}`,
    text:
      ctx.root === nil
        ? `The tree is empty, so the new node becomes the root.`
        : `We insert like in a plain binary search tree: walk down from the root, comparing ${key} with each key, until we reach a nil leaf.`,
  })

  let y = nil
  let x = ctx.root
  while (x !== nil) {
    y = x
    const goLeft = key < x.key
    emit({
      proc: "RBInsert",
      lines: [3, 4, goLeft ? 5 : 6],
      title: `Compare ${key} with ${x.key}`,
      text: `${key} ${goLeft ? "<" : ">"} ${x.key}, so we continue in the ${goLeft ? "left" : "right"} subtree.`,
      marks: buildMarks([[x.id, "x", "focus"]]),
    })
    x = goLeft ? x.left : x.right
  }

  const z: RB = {
    id: keyId(key),
    key,
    color: "red",
    left: nil,
    right: nil,
    p: y,
  }
  if (y === nil) ctx.root = z
  else if (key < y.key) y.left = z
  else y.right = z

  emit({
    proc: "RBInsert",
    lines: [7, y === nil ? 8 : key < y.key ? 9 : 10, 11, 12],
    title: `Attach ${key} as a red leaf`,
    text:
      y === nil
        ? `z becomes the root and is coloured red. Property E2 (root is black) is violated; the fixup will repair it.`
        : y.color === "red"
          ? `z is attached below ${y.key} and coloured red. Red nodes keep the black height (E5) intact, but z.p is red too: property E4 is violated. RBInsertFixup(z) repairs it.`
          : `z is attached below ${y.key} and coloured red. A red node under a black parent violates nothing, so the fixup will terminate immediately.`,
    marks: buildMarks([
      [z.id, "z", "focus"],
      ...(y !== nil ? ([[y.id, "z.p", "relative"]] as MarkInput[]) : []),
    ]),
  })

  // --- RBInsertFixup
  const insMarks = (zz: RB): Mark[] => {
    const inputs: MarkInput[] = [[zz.id, "z", "focus"]]
    if (zz.p !== nil) {
      inputs.push([zz.p.id, "z.p", "relative"])
      if (zz.p.p !== nil) inputs.push([zz.p.p.id, "z.p.p", "relative"])
    }
    return buildMarks(inputs)
  }

  let zz = z
  while (zz.p.color === "red") {
    emit({
      proc: "RBInsertFixup",
      lines: [1],
      title: "z.p is red → E4 violated",
      text: `z (${zz.key}) and its parent (${zz.p.key}) are both red. We have to fix this before it spreads further up. The grandparent ${zz.p.p.key} must be black, because the parent is red.`,
      marks: insMarks(zz),
    })

    const g = zz.p.p
    const m = zz.p !== g.left // mirrored case: parent is the right child
    const mirrored = m
    const near: Side = m ? "right" : "left" // side of z.p below g
    const far = other(near) // side of the aunt
    const aunt = g[far]
    const auntMarks = (zn: RB): MarkInput[] => [
      [zn.id, "z", "focus"],
      [zn.p.id, "z.p", "relative"],
      [g.id, "z.p.p", "relative"],
      [childId(ctx, g, far), "y", "relative"],
    ]

    if (aunt.color === "red") {
      emit({
        proc: "RBInsertFixup",
        lines: [2, 3, 4],
        mirrored,
        caseTag: "Case 1",
        title: "Case 1: aunt y is red",
        text: `The parent is the ${near} child of its parent${m ? " (mirrored case: left and right are swapped in the pseudocode)" : ""}. The aunt y = ${aunt.key} is red. We can push the blackness of the grandparent down.`,
        marks: buildMarks(auntMarks(zz)),
      })
      zz.p.color = "black"
      aunt.color = "black"
      g.color = "red"
      emit({
        proc: "RBInsertFixup",
        lines: [5, 6, 7],
        mirrored,
        caseTag: "Case 1",
        title: "Recolour parent, aunt and grandparent",
        text: `z.p and y become black, z.p.p (${g.key}) becomes red. Every path through the grandparent still has the same number of black nodes, but ${g.key} might now clash with its own parent.`,
        marks: buildMarks(auntMarks(zz)),
      })
      zz = g
      emit({
        proc: "RBInsertFixup",
        lines: [8],
        mirrored,
        caseTag: "Case 1",
        title: "Move z two levels up",
        text: `z = z.p.p. The violation (if any) is now at ${zz.key}, and the loop checks again.`,
        marks: insMarks(zz),
      })
    } else {
      emit({
        proc: "RBInsertFixup",
        lines: [2, 3, 4],
        mirrored,
        title: "Aunt y is black",
        text: `The parent is the ${near} child of its parent${m ? " (mirrored case)" : ""}. The aunt y is ${aunt === nil ? "a nil leaf (black)" : `${aunt.key} (black)`}, so recolouring alone cannot help; we need rotations (Case 2 or 3).`,
        marks: buildMarks(auntMarks(zz)),
      })

      const inner = zz === zz.p[far]
      emit({
        proc: "RBInsertFixup",
        lines: [10],
        mirrored,
        caseTag: inner ? "Case 2" : "Case 3",
        title: inner
          ? "z is an inner child → Case 2"
          : "z is an outer child → Case 3",
        text: inner
          ? `z lies on the "inner" side (it is the ${far} child of a ${near} child). We first rotate it to the outside so that Case 3 applies.`
          : `z lies on the "outer" side (it is the ${near} child of a ${near} child), so we can go directly to Case 3.`,
        marks: buildMarks(auntMarks(zz)),
      })

      if (inner) {
        zz = zz.p
        emit({
          proc: "RBInsertFixup",
          lines: [11],
          mirrored,
          caseTag: "Case 2",
          title: "z = z.p",
          text: `z now points to the old parent (${zz.key}).`,
          marks: insMarks(zz),
        })
        const pivot = zz
        const child = pivot[far]
        rotate(ctx, pivot, near)
        emit({
          proc: "RBInsertFixup",
          lines: [12],
          mirrored,
          caseTag: "Case 2",
          title: `${near === "left" ? "LeftRotate" : "RightRotate"}(z)`,
          text: `Rotating at ${pivot.key} moves ${child.key} up. The old z (${child.key}) is now the parent and ${pivot.key} (our z) is its ${near} child, an outer child. Labels show the roles before the rotation.`,
          marks: buildMarks([
            [pivot.id, "z", "focus"],
            [child.id, "z.p (new)", "pivot"],
          ]),
        })
      }

      zz.p.color = "black"
      zz.p.p.color = "red"
      emit({
        proc: "RBInsertFixup",
        lines: [13, 14],
        mirrored,
        caseTag: "Case 3",
        title: "Recolour parent black, grandparent red",
        text: `z.p (${zz.p.key}) becomes black and z.p.p (${zz.p.p.key}) becomes red. This breaks black heights on the aunt's side; the following rotation fixes that.`,
        marks: insMarks(zz),
      })

      const top = zz.p.p
      const up = zz.p
      rotate(ctx, top, far)
      emit({
        proc: "RBInsertFixup",
        lines: [15],
        mirrored,
        caseTag: "Case 3",
        title: `${far === "left" ? "LeftRotate" : "RightRotate"}(z.p.p)`,
        text: `Rotating at ${top.key} moves ${up.key} (black) to the top of this subtree with the two red nodes ${zz.key} and ${top.key} below it. Black heights are restored; z.p is black, so the loop ends.`,
        marks: buildMarks([
          [zz.id, "z", "focus"],
          [up.id, "z.p", "pivot"],
          [top.id, "z.p.p", "pivot"],
        ]),
      })
    }
  }

  emit({
    proc: "RBInsertFixup",
    lines: [1],
    title: "Loop ends",
    text:
      zz.p === nil
        ? `z (${zz.key}) is the root, and its parent is the black sentinel T.nil, so the loop condition is false.`
        : `z.p (${zz.p.key}) is black, so no two red nodes are adjacent any more.`,
    marks: insMarks(zz),
  })

  const wasRed = ctx.root.color === "red"
  ctx.root.color = "black"
  emit({
    proc: "RBInsertFixup",
    lines: [18],
    title: "Colour the root black",
    text: wasRed
      ? `The root ${ctx.root.key} was red (E2 violated), so it is coloured black. This adds one black node to every path, which is allowed.`
      : `The root is already black. Nothing to do. Insert of ${key} is complete: all properties E1–E5 hold.`,
    marks: buildMarks([[ctx.root.id, "root", "relative"]]),
  })

  return steps
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

export function deleteSteps(tree: SnapNode, key: number): Step[] {
  const ctx = createCtx(tree)
  const { nil } = ctx
  const { steps, emit } = createEmitter(ctx, "delete", `Pop ${key}`)

  // --- Search
  emit({
    proc: "Search",
    lines: [1],
    title: `Search for key ${key}`,
    text:
      ctx.root === nil
        ? `The tree is empty, there is nothing to delete.`
        : `First we locate the node z with key ${key}, exactly like in a binary search tree.`,
  })

  let s = ctx.root
  while (s !== nil && key !== s.key) {
    const goLeft = key < s.key
    emit({
      proc: "Search",
      lines: [2, goLeft ? 3 : 4],
      title: `Compare ${key} with ${s.key}`,
      text: `${key} ${goLeft ? "<" : ">"} ${s.key}, so we continue in the ${goLeft ? "left" : "right"} subtree.`,
      marks: buildMarks([[s.id, "x", "focus"]]),
    })
    s = goLeft ? s.left : s.right
  }

  if (s === nil) {
    emit({
      proc: "Search",
      lines: [2, 5],
      title: "Key not found",
      text: `We reached a nil leaf: key ${key} is not in the tree. The tree stays unchanged.`,
    })
    return steps
  }

  const z = s
  emit({
    proc: "Search",
    lines: [2, 5],
    title: `Found z = ${key}`,
    text: `Now RBDelete(z) removes this node.`,
    marks: buildMarks([[z.id, "z", "focus"]]),
  })

  // --- RBDelete
  let y = z
  let yOrig = y.color
  let x: RB
  let xId: string

  emit({
    proc: "RBDelete",
    lines: [1, 2],
    title: "Remember the colour of y",
    text: `y points to the node that is actually removed from, or moved inside, the tree. Initially y = z. We remember its colour (${yOrig}) because only removing/moving a black node can break the red-black properties.`,
    marks: buildMarks([[z.id, "z = y", "focus"]]),
  })

  if (z.left === nil || z.right === nil) {
    const childSide: Side = z.left === nil ? "right" : "left"
    const baseLine = z.left === nil ? 3 : 6
    const zp = z.p
    const zSide: Side = zp !== nil && z === zp.left ? "left" : "right"
    x = z[childSide]
    const preXId = childId(ctx, z, childSide)
    emit({
      proc: "RBDelete",
      lines: [baseLine, baseLine + 1],
      title: `z has no ${z.left === nil ? "left" : "right"} child`,
      text: `x = z.${childSide} will take the place of z${x === nil ? " (here it is a nil leaf)" : ""}.`,
      marks: buildMarks([
        [z.id, "z = y", "focus"],
        [preXId, "x", "relative"],
      ]),
    })
    transplant(ctx, z, x)
    xId =
      x !== nil
        ? x.id
        : zp === nil
          ? "nil-root"
          : `nil-${zp.id}-${nilSuffix(zSide)}`
    emit({
      proc: "RBDelete",
      lines: [baseLine + 2],
      title: "RBTransplant(z, x)",
      text: `z is spliced out: its parent now points to x directly.`,
      marks: buildMarks([[xId, "x", "relative"]]),
    })
  } else {
    // two children: use the successor
    let succ = z.right
    while (succ.left !== nil) succ = succ.left
    emit({
      proc: "RBDelete",
      lines: [9, 10, 11],
      title: "z has two children: find the successor y",
      text: `y = Minimum(z.right) = ${succ.key}. Instead of deleting z, y will take z's place (and z's colour). So the node that really leaves its old position is y, and we need to remember y's original colour.`,
      marks: buildMarks([
        [z.id, "z", "focus"],
        [succ.id, "y", "relative"],
      ]),
    })

    y = succ
    yOrig = y.color
    x = y.right
    const yp = y.p

    emit({
      proc: "RBDelete",
      lines: [12],
      title: `y-orig-color = ${yOrig}, x = y.right`,
      text: `y (${y.key}) has no left child, so x = y.right (${x === nil ? "a nil leaf" : x.key}) will fill the gap that y leaves behind. y's original colour is ${yOrig}.`,
      marks: buildMarks([
        [z.id, "z", "focus"],
        [y.id, "y", "relative"],
        [childId(ctx, y, "right"), "x", "relative"],
      ]),
    })

    const direct = y.p === z
    if (direct) {
      x.p = y
      xId = x !== nil ? x.id : `nil-${y.id}-R`
    } else {
      xId = x !== nil ? x.id : `nil-${yp.id}-L`
      transplant(ctx, y, y.right)
      y.right = z.right
      y.right.p = y
    }
    transplant(ctx, z, y)
    y.left = z.left
    y.left.p = y
    y.color = z.color

    emit({
      proc: "RBDelete",
      lines: [direct ? 13 : 14, 15, 16, 17, 18],
      title: "y replaces z",
      text: `y is moved into z's position, adopts z's children and z's colour (${y.color}). x now sits where y used to be.${yOrig === "black" ? " Since y was black, every path through y's old position lost one black node." : " Since y was red, no black height changed."}`,
      marks: buildMarks([
        [y.id, "y", "focus"],
        [xId, "x", "relative"],
      ]),
    })
  }

  if (yOrig === "red") {
    emit({
      proc: "RBDelete",
      lines: [19],
      title: "y-orig-color is red → done",
      text: `A red node was removed. No black heights changed, no two red nodes became adjacent, and a red node cannot have been the root. All properties E1–E5 hold; no fixup is necessary.`,
      marks: buildMarks([[xId, "x", "relative"]]),
    })
    return steps
  }

  emit({
    proc: "RBDelete",
    lines: [19],
    title: "y-orig-color is black → RBDeleteFixup(x)",
    text: `A black node was removed, so E5 may be violated (and E2/E4 if x is red or became the root). We pretend that x carries an extra black unit ("double black", or "red-black" if x is red) and push it upwards until it can be absorbed.`,
    marks: buildMarks([[xId, "x", "focus"]], xId),
  })

  // --- RBDeleteFixup
  const xMarks = (): MarkInput[] => {
    const inputs: MarkInput[] = [[xId, "x", "focus"]]
    if (x.p !== nil) inputs.push([x.p.id, "x.p", "relative"])
    return inputs
  }

  while (x !== ctx.root && x.color === "black") {
    emit({
      proc: "RBDeleteFixup",
      lines: [1],
      title: "x is black and not the root",
      text: `x carries an extra black unit on top of its own black colour (double black). The loop pushes this extra black upwards or removes it with rotations.`,
      marks: buildMarks(xMarks(), xId),
    })

    const p = x.p
    const m = x !== p.left // mirrored: x is the right child
    const near: Side = m ? "right" : "left" // side of x below p
    const far = other(near) // side of the sibling
    const L = (n: Side) => (n === "left" ? "LeftRotate" : "RightRotate")
    let w = p[far]
    const sibMarks = (): MarkInput[] => [...xMarks(), [w.id, "w", "relative"]]
    const nearChild = (): MarkInput => [
      childId(ctx, w, near),
      `w.${near}`,
      "relative",
    ]
    const farChild = (): MarkInput => [
      childId(ctx, w, far),
      `w.${far}`,
      "relative",
    ]

    if (w.color === "red") {
      emit({
        proc: "RBDeleteFixup",
        lines: [2, 3, 4],
        mirrored: m,
        caseTag: "Case 1",
        title: "Case 1: sibling w is red",
        text: `x is the ${near} child${m ? " (mirrored case: left and right are swapped in the pseudocode)" : ""}, its sibling w = ${w.key} is red. Because w is red, its children and x.p are black. We turn this into a case with a black sibling.`,
        marks: buildMarks(sibMarks(), xId),
      })
      w.color = "black"
      p.color = "red"
      emit({
        proc: "RBDeleteFixup",
        lines: [5, 6],
        mirrored: m,
        caseTag: "Case 1",
        title: "Recolour w black and x.p red",
        text: `w becomes black and x.p (${p.key}) becomes red. The rotation below restores the black heights.`,
        marks: buildMarks(sibMarks(), xId),
      })
      rotate(ctx, p, near)
      emit({
        proc: "RBDeleteFixup",
        lines: [7],
        mirrored: m,
        caseTag: "Case 1",
        title: `${L(near)}(x.p)`,
        text: `Rotating at ${p.key} moves w (${w.key}) above it. x keeps its extra black but now has a different sibling. Labels show the roles before the rotation.`,
        marks: buildMarks(
          [
            [xId, "x", "focus"],
            [p.id, "x.p", "pivot"],
            [w.id, "w", "pivot"],
          ],
          xId
        ),
      })
      w = x.p[far]
      emit({
        proc: "RBDeleteFixup",
        lines: [8],
        mirrored: m,
        caseTag: "Case 1",
        title: "w = x.p.right (new sibling)",
        text: `The new sibling of x is ${w === nil ? "nil" : w.key}. It is black, so we continue with Case 2, 3 or 4.`,
        marks: buildMarks(sibMarks(), xId),
      })
    } else {
      emit({
        proc: "RBDeleteFixup",
        lines: [2, 3, 4],
        mirrored: m,
        title: "Sibling w is black",
        text: `x is the ${near} child${m ? " (mirrored case)" : ""} and its sibling w = ${w.key} is black. Next we look at the colours of w's children to decide between Case 2, 3 and 4.`,
        marks: buildMarks(sibMarks(), xId),
      })
    }

    if (w[near].color === "black" && w[far].color === "black") {
      emit({
        proc: "RBDeleteFixup",
        lines: [9],
        mirrored: m,
        caseTag: "Case 2",
        title: "Case 2: both children of w are black",
        text: `w and both its children are black. We can take one black away from w's side too, which keeps the black count equal on both sides of x.p, and move the extra black up.`,
        marks: buildMarks([...sibMarks(), nearChild(), farChild()], xId),
      })
      w.color = "red"
      emit({
        proc: "RBDeleteFixup",
        lines: [10],
        mirrored: m,
        caseTag: "Case 2",
        title: "Recolour w red",
        text: `w (${w.key}) becomes red. Now both subtrees of x.p have lost one black node relative to before.`,
        marks: buildMarks(sibMarks(), xId),
      })
      x = p
      xId = p.id
      emit({
        proc: "RBDeleteFixup",
        lines: [11],
        mirrored: m,
        caseTag: "Case 2",
        title: "x = x.p: extra black moves up",
        text:
          p.color === "red"
            ? `x is now ${p.key}, which is red: it becomes "red-black". The loop ends and we can simply colour it black.`
            : p === ctx.root
              ? `x is now the root ${p.key}. The loop ends and the extra black simply disappears (all paths lose one black node equally).`
              : `x is now ${p.key}, which is black (double black). The loop repeats one level higher.`,
        marks: buildMarks(xMarks(), xId),
      })
    } else {
      const case3 = w[far].color === "black"
      emit({
        proc: "RBDeleteFixup",
        lines: [9, 12, 13],
        mirrored: m,
        caseTag: case3 ? "Case 3" : "Case 4",
        title: case3
          ? `Case 3: w.${far} is black (w.${near} is red)`
          : `Case 4: w.${far} is red`,
        text: case3
          ? `The far child of w is black and the near child is red. We rotate w so that its red child ends up on the far side, which gives Case 4.`
          : `The far child of w (${w[far].key}) is red. This is the final case: one rotation and some recolouring absorb the extra black.`,
        marks: buildMarks([...sibMarks(), nearChild(), farChild()], xId),
      })

      if (case3) {
        const nc = w[near]
        nc.color = "black"
        w.color = "red"
        emit({
          proc: "RBDeleteFixup",
          lines: [14, 15],
          mirrored: m,
          caseTag: "Case 3",
          title: `Recolour w.${near} black and w red`,
          text: `Colours are swapped between w (${w.key}) and its near child (${nc.key}) so that the rotation keeps black heights intact.`,
          marks: buildMarks([...sibMarks(), nearChild()], xId),
        })
        const oldW = w
        rotate(ctx, w, far)
        emit({
          proc: "RBDeleteFixup",
          lines: [16],
          mirrored: m,
          caseTag: "Case 3",
          title: `${L(far)}(w)`,
          text: `Rotating at ${oldW.key} moves ${nc.key} up as the new sibling of x; w is now its child on the far side. Labels show the roles before the rotation.`,
          marks: buildMarks(
            [
              [xId, "x", "focus"],
              [oldW.id, "w", "pivot"],
              [nc.id, `w.${near}`, "pivot"],
            ],
            xId
          ),
        })
        w = x.p[far]
        emit({
          proc: "RBDeleteFixup",
          lines: [17],
          mirrored: m,
          caseTag: "Case 3",
          title: "w = x.p.right (new sibling)",
          text: `The new sibling is ${w.key}; its far child is red, so Case 4 applies now.`,
          marks: buildMarks([...sibMarks(), farChild()], xId),
        })
      }

      // Case 4
      const pColor = p.color
      w.color = pColor
      p.color = "black"
      w[far].color = "black"
      emit({
        proc: "RBDeleteFixup",
        lines: [18, 19, 20],
        mirrored: m,
        caseTag: "Case 4",
        title: "Recolour w, x.p and w's far child",
        text: `w takes the colour of x.p (${pColor}), x.p becomes black and w's far child (${w[far].key}) becomes black. After the rotation, the extra black of x is paid by x.p's black.`,
        marks: buildMarks([...sibMarks(), farChild()], xId),
      })
      rotate(ctx, p, near)
      emit({
        proc: "RBDeleteFixup",
        lines: [21],
        mirrored: m,
        caseTag: "Case 4",
        title: `${L(near)}(x.p)`,
        text: `Rotating at ${p.key} moves w (${w.key}) up. x gets one more black ancestor (x.p), which cancels its extra black. Labels show the roles before the rotation.`,
        marks: buildMarks(
          [
            [xId, "x", "focus"],
            [p.id, "x.p", "pivot"],
            [w.id, "w", "pivot"],
          ],
          xId
        ),
      })
      x = ctx.root
      xId = x.id
      emit({
        proc: "RBDeleteFixup",
        lines: [22],
        mirrored: m,
        caseTag: "Case 4",
        title: "x = T.root",
        text: `Setting x to the root terminates the loop; the extra black has been absorbed.`,
        marks: buildMarks([[xId, "x", "focus"]], xId),
      })
    }
  }

  emit({
    proc: "RBDeleteFixup",
    lines: [1],
    title: "Loop ends",
    text:
      x === ctx.root
        ? `x is the root. The extra black unit simply vanishes.`
        : `x is red: it holds one black unit (red-black), which we absorb by colouring it black.`,
    marks: buildMarks(xMarks(), xId),
  })

  if (x !== nil) x.color = "black"
  emit({
    proc: "RBDeleteFixup",
    lines: [25],
    title: "x.color = black",
    text: `The extra black is absorbed. Delete of ${key} is complete: ${ctx.root === nil ? "the tree is empty." : "all properties E1–E5 hold again."}`,
    marks: x !== nil ? buildMarks([[x.id, "x", "relative"]]) : [],
  })

  return steps
}
