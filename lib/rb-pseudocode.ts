export type ProcId =
  | "Search"
  | "RBInsert"
  | "RBInsertFixup"
  | "RBDelete"
  | "RBDeleteFixup"

export type PseudoLine = {
  indent: number
  text: string
  comment?: string
  /** Line is not mirrored when the left/right-swapped variant is shown */
  fixed?: boolean
}

export type Pseudocode = {
  signature: string
  lines: PseudoLine[]
}

export const PSEUDOCODE: Record<ProcId, Pseudocode> = {
  Search: {
    signature: "Search(T, k)",
    lines: [
      { indent: 0, text: "x = T.root" },
      { indent: 0, text: "while x ≠ T.nil and k ≠ x.key do" },
      { indent: 1, text: "if k < x.key then x = x.left" },
      { indent: 1, text: "else x = x.right" },
      { indent: 0, text: "return x" },
    ],
  },
  RBInsert: {
    signature: "RBInsert(T, z)",
    lines: [
      { indent: 0, text: "y = T.nil" },
      { indent: 0, text: "x = T.root" },
      { indent: 0, text: "while x ≠ T.nil do" },
      { indent: 1, text: "y = x" },
      { indent: 1, text: "if z.key < x.key then x = x.left" },
      { indent: 1, text: "else x = x.right" },
      { indent: 0, text: "z.p = y" },
      { indent: 0, text: "if y == T.nil then T.root = z" },
      { indent: 0, text: "else if z.key < y.key then y.left = z" },
      { indent: 0, text: "else y.right = z" },
      { indent: 0, text: "z.left = T.nil; z.right = T.nil" },
      { indent: 0, text: "z.color = red" },
      { indent: 0, text: "RBInsertFixup(T, z)" },
    ],
  },
  RBInsertFixup: {
    signature: "RBInsertFixup(T, z)",
    lines: [
      { indent: 0, text: "while z.p.color == red do" },
      { indent: 1, text: "if z.p == z.p.p.left then" },
      { indent: 2, text: "y = z.p.p.right", comment: "aunt of z" },
      { indent: 2, text: "if y.color == red then", comment: "Case 1" },
      { indent: 3, text: "z.p.color = black" },
      { indent: 3, text: "y.color = black" },
      { indent: 3, text: "z.p.p.color = red" },
      { indent: 3, text: "z = z.p.p" },
      { indent: 2, text: "else" },
      { indent: 3, text: "if z == z.p.right then", comment: "Case 2" },
      { indent: 4, text: "z = z.p" },
      { indent: 4, text: "LeftRotate(z)" },
      { indent: 3, text: "z.p.color = black", comment: "Case 3" },
      { indent: 3, text: "z.p.p.color = red" },
      { indent: 3, text: "RightRotate(z.p.p)" },
      { indent: 1, text: "else", fixed: true },
      {
        indent: 2,
        text: "… as above, left and right swapped",
        fixed: true,
      },
      { indent: 0, text: "T.root.color = black", fixed: true },
    ],
  },
  RBDelete: {
    signature: "RBDelete(T, z)",
    lines: [
      { indent: 0, text: "y = z" },
      { indent: 0, text: "y-orig-color = y.color" },
      { indent: 0, text: "if z.left == T.nil then" },
      { indent: 1, text: "x = z.right" },
      { indent: 1, text: "RBTransplant(T, z, z.right)" },
      { indent: 0, text: "else if z.right == T.nil then" },
      { indent: 1, text: "x = z.left" },
      { indent: 1, text: "RBTransplant(T, z, z.left)" },
      { indent: 0, text: "else" },
      { indent: 1, text: "y = Minimum(z.right)", comment: "successor of z" },
      { indent: 1, text: "y-orig-color = y.color" },
      { indent: 1, text: "x = y.right" },
      { indent: 1, text: "if y.p == z then x.p = y" },
      {
        indent: 1,
        text: "else RBTransplant(T, y, y.right); y.right = z.right; y.right.p = y",
      },
      { indent: 1, text: "RBTransplant(T, z, y)" },
      { indent: 1, text: "y.left = z.left" },
      { indent: 1, text: "y.left.p = y" },
      { indent: 1, text: "y.color = z.color" },
      { indent: 0, text: "if y-orig-color == black then RBDeleteFixup(T, x)" },
    ],
  },
  RBDeleteFixup: {
    signature: "RBDeleteFixup(T, x)",
    lines: [
      { indent: 0, text: "while x ≠ T.root and x.color == black do" },
      { indent: 1, text: "if x == x.p.left then" },
      { indent: 2, text: "w = x.p.right", comment: "sibling of x" },
      { indent: 2, text: "if w.color == red then", comment: "Case 1" },
      { indent: 3, text: "w.color = black" },
      { indent: 3, text: "x.p.color = red" },
      { indent: 3, text: "LeftRotate(x.p)" },
      { indent: 3, text: "w = x.p.right" },
      {
        indent: 2,
        text: "if w.left.color == black and w.right.color == black then",
        comment: "Case 2",
      },
      { indent: 3, text: "w.color = red" },
      { indent: 3, text: "x = x.p" },
      { indent: 2, text: "else" },
      { indent: 3, text: "if w.right.color == black then", comment: "Case 3" },
      { indent: 4, text: "w.left.color = black" },
      { indent: 4, text: "w.color = red" },
      { indent: 4, text: "RightRotate(w)" },
      { indent: 4, text: "w = x.p.right" },
      { indent: 3, text: "w.color = x.p.color", comment: "Case 4" },
      { indent: 3, text: "x.p.color = black" },
      { indent: 3, text: "w.right.color = black" },
      { indent: 3, text: "LeftRotate(x.p)" },
      { indent: 3, text: "x = T.root" },
      { indent: 1, text: "else", fixed: true },
      {
        indent: 2,
        text: "… as above, left and right swapped",
        fixed: true,
      },
      { indent: 0, text: "x.color = black", fixed: true },
    ],
  },
}

export const LEFT_ROTATE: Pseudocode = {
  signature: "LeftRotate(T, x)",
  lines: [
    { indent: 0, text: "y = x.right" },
    { indent: 0, text: "x.right = y.left" },
    { indent: 0, text: "if y.left ≠ T.nil then y.left.p = x" },
    { indent: 0, text: "y.p = x.p" },
    { indent: 0, text: "if x.p == T.nil then T.root = y" },
    { indent: 0, text: "else if x == x.p.left then x.p.left = y" },
    { indent: 0, text: "else x.p.right = y" },
    { indent: 0, text: "y.left = x" },
    { indent: 0, text: "x.p = y" },
  ],
}

/** Swap left/right in a line of pseudocode (for the mirrored case). */
export function mirrorText(text: string): string {
  return text.replace(/left|right|Left|Right/g, (m) => {
    switch (m) {
      case "left":
        return "right"
      case "right":
        return "left"
      case "Left":
        return "Right"
      default:
        return "Left"
    }
  })
}
