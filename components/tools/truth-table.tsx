"use client"

import { IconAlertCircle, IconCheck, IconX } from "@tabler/icons-react"
import { useEffect, useRef, useState } from "react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "../ui/alert"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card"
import { Field, FieldDescription, FieldLabel } from "../ui/field"
import { Input } from "../ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table"

type ASTNode =
  | { type: "variable"; name: string }
  | { type: "unary"; op: "not"; operand: ASTNode }
  | {
      type: "binary"
      op: "and" | "or" | "xor" | "implies" | "iff" | "nand" | "nor"
      left: ASTNode
      right: ASTNode
    }

type Token =
  | { type: "VARIABLE"; val: string }
  | { type: "NOT"; val: string }
  | { type: "AND"; val: string }
  | { type: "OR"; val: string }
  | { type: "XOR"; val: string }
  | { type: "IMPLIES"; val: string }
  | { type: "IFF"; val: string }
  | { type: "NAND"; val: string }
  | { type: "NOR"; val: string }
  | { type: "LPAREN"; val: string }
  | { type: "RPAREN"; val: string }

// Tokenizer
function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    const char = input[i]
    if (/\s/.test(char)) {
      i++
      continue
    }

    // Check 3-character operators
    if (input.slice(i, i + 3) === "<->") {
      tokens.push({ type: "IFF", val: "<->" })
      i += 3
      continue
    }
    if (input.slice(i, i + 3) === "<=>") {
      tokens.push({ type: "IFF", val: "<=>" })
      i += 3
      continue
    }

    // Check 2-character operators
    if (input.slice(i, i + 2) === "->") {
      tokens.push({ type: "IMPLIES", val: "->" })
      i += 2
      continue
    }
    if (input.slice(i, i + 2) === "=>") {
      tokens.push({ type: "IMPLIES", val: "=>" })
      i += 2
      continue
    }
    if (input.slice(i, i + 2) === "&&") {
      tokens.push({ type: "AND", val: "&&" })
      i += 2
      continue
    }
    if (input.slice(i, i + 2) === "||") {
      tokens.push({ type: "OR", val: "||" })
      i += 2
      continue
    }

    // Single characters
    if (char === "(") {
      tokens.push({ type: "LPAREN", val: "(" })
      i++
      continue
    }
    if (char === ")") {
      tokens.push({ type: "RPAREN", val: ")" })
      i++
      continue
    }
    if (char === "!" || char === "~" || char === "¬") {
      tokens.push({ type: "NOT", val: char })
      i++
      continue
    }
    if (char === "&" || char === "∧" || char === "*") {
      tokens.push({ type: "AND", val: char })
      i++
      continue
    }
    if (char === "|" || char === "∨" || char === "+") {
      tokens.push({ type: "OR", val: char })
      i++
      continue
    }
    if (char === "^" || char === "⊕") {
      tokens.push({ type: "XOR", val: char })
      i++
      continue
    }
    if (char === "≡" || char === "⇔") {
      tokens.push({ type: "IFF", val: char })
      i++
      continue
    }
    if (char === "→" || char === "⇒") {
      tokens.push({ type: "IMPLIES", val: char })
      i++
      continue
    }
    if (char === "⊼") {
      tokens.push({ type: "NAND", val: char })
      i++
      continue
    }
    if (char === "⊽") {
      tokens.push({ type: "NOR", val: char })
      i++
      continue
    }

    // Words & Identifiers
    if (/[a-zA-Z]/.test(char)) {
      let word = ""
      while (i < input.length && /[a-zA-Z0-9]/.test(input[i])) {
        word += input[i]
        i++
      }
      const upper = word.toUpperCase()
      if (upper === "NOT") tokens.push({ type: "NOT", val: word })
      else if (upper === "AND") tokens.push({ type: "AND", val: word })
      else if (upper === "OR") tokens.push({ type: "OR", val: word })
      else if (upper === "XOR") tokens.push({ type: "XOR", val: word })
      else if (upper === "IMPLIES") tokens.push({ type: "IMPLIES", val: word })
      else if (upper === "IFF") tokens.push({ type: "IFF", val: word })
      else if (upper === "NAND") tokens.push({ type: "NAND", val: word })
      else if (upper === "NOR") tokens.push({ type: "NOR", val: word })
      else {
        // Variable token
        tokens.push({ type: "VARIABLE", val: word })
      }
      continue
    }

    throw new Error(`Unexpected character: "${char}" at index ${i}`)
  }
  return tokens
}

// Parser
// Grammar Precedence (lowest to highest):
// equivalence (iff) < implication (implies) < disjunction (or, nor, xor) < conjunction (and, nand) < negation (not) < primary
class Parser {
  private tokens: Token[]
  private pos = 0

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }

  private next(): Token | undefined {
    return this.tokens[this.pos++]
  }

  private match(type: Token["type"]): boolean {
    const t = this.peek()
    if (t && t.type === type) {
      this.pos++
      return true
    }
    return false
  }

  parse(): ASTNode {
    const node = this.parseEquivalence()
    if (this.pos < this.tokens.length) {
      throw new Error(
        `Unexpected extra tokens starting at "${this.tokens[this.pos].val}"`
      )
    }
    return node
  }

  private parseEquivalence(): ASTNode {
    let node = this.parseImplication()
    while (this.match("IFF")) {
      const right = this.parseImplication()
      node = { type: "binary", op: "iff", left: node, right }
    }
    return node
  }

  private parseImplication(): ASTNode {
    // Implication is typically right-associative (e.g. A -> B -> C is A -> (B -> C))
    // Let's parse it right-associatively
    let node = this.parseDisjunction()
    if (this.match("IMPLIES")) {
      const right = this.parseImplication()
      node = { type: "binary", op: "implies", left: node, right }
    }
    return node
  }

  private parseDisjunction(): ASTNode {
    let node = this.parseConjunction()
    while (true) {
      if (this.match("OR")) {
        const right = this.parseConjunction()
        node = { type: "binary", op: "or", left: node, right }
      } else if (this.match("XOR")) {
        const right = this.parseConjunction()
        node = { type: "binary", op: "xor", left: node, right }
      } else if (this.match("NOR")) {
        const right = this.parseConjunction()
        node = { type: "binary", op: "nor", left: node, right }
      } else {
        break
      }
    }
    return node
  }

  private parseConjunction(): ASTNode {
    let node = this.parseNegation()
    while (true) {
      if (this.match("AND")) {
        const right = this.parseNegation()
        node = { type: "binary", op: "and", left: node, right }
      } else if (this.match("NAND")) {
        const right = this.parseNegation()
        node = { type: "binary", op: "nand", left: node, right }
      } else {
        break
      }
    }
    return node
  }

  private parseNegation(): ASTNode {
    if (this.match("NOT")) {
      const operand = this.parseNegation()
      return { type: "unary", op: "not", operand }
    }
    return this.parsePrimary()
  }

  private parsePrimary(): ASTNode {
    const t = this.peek()
    if (!t) {
      throw new Error("Unexpected end of formula")
    }

    if (this.match("LPAREN")) {
      const node = this.parseEquivalence()
      if (!this.match("RPAREN")) {
        throw new Error("Missing closing parenthesis ')'")
      }
      return node
    }

    if (this.match("VARIABLE")) {
      return { type: "variable", name: t.val }
    }

    throw new Error(`Unexpected token "${t.val}"`)
  }
}

// Helpers for AST
function stringify(node: ASTNode): string {
  if (node.type === "variable") {
    return node.name
  }
  if (node.type === "unary") {
    const operandStr = stringify(node.operand)
    if (node.operand.type === "binary") {
      return `¬(${operandStr})`
    }
    return `¬${operandStr}`
  }

  const opSymbols: Record<string, string> = {
    and: " ∧ ",
    or: " ∨ ",
    xor: " ⊕ ",
    implies: " ⇒ ",
    iff: " ⇔ ",
    nand: " ⊼ ",
    nor: " ⊽ ",
  }

  const leftStr = stringify(node.left)
  const rightStr = stringify(node.right)

  const getPrecedence = (n: ASTNode): number => {
    if (n.type === "variable") return 10
    if (n.type === "unary") return 9
    if (n.type === "binary") {
      switch (n.op) {
        case "and":
        case "nand":
          return 8
        case "or":
        case "nor":
        case "xor":
          return 7
        case "implies":
          return 6
        case "iff":
          return 5
      }
    }
    return 0
  }

  const currentPrec = getPrecedence(node)
  const leftPrec = getPrecedence(node.left)
  const rightPrec = getPrecedence(node.right)

  const formattedLeft = leftPrec < currentPrec ? `(${leftStr})` : leftStr
  const formattedRight = rightPrec <= currentPrec ? `(${rightStr})` : rightStr

  return `${formattedLeft}${opSymbols[node.op]}${formattedRight}`
}

function getASTSize(node: ASTNode): number {
  if (node.type === "variable") return 1
  if (node.type === "unary") return 1 + getASTSize(node.operand)
  return 1 + getASTSize(node.left) + getASTSize(node.right)
}

function collectVariables(
  node: ASTNode,
  set: Set<string> = new Set()
): string[] {
  if (node.type === "variable") {
    set.add(node.name)
  } else if (node.type === "unary") {
    collectVariables(node.operand, set)
  } else if (node.type === "binary") {
    collectVariables(node.left, set)
    collectVariables(node.right, set)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

function collectSubExpressions(node: ASTNode): ASTNode[] {
  const list: ASTNode[] = []
  function traverse(n: ASTNode) {
    if (n.type === "variable") return
    if (n.type === "unary") {
      traverse(n.operand)
    } else if (n.type === "binary") {
      traverse(n.left)
      traverse(n.right)
    }
    list.push(n)
  }
  traverse(node)
  return list
}

function evaluate(node: ASTNode, env: Record<string, boolean>): boolean {
  if (node.type === "variable") {
    return env[node.name] ?? false
  }
  if (node.type === "unary") {
    return !evaluate(node.operand, env)
  }

  const leftVal = evaluate(node.left, env)
  const rightVal = evaluate(node.right, env)

  switch (node.op) {
    case "and":
      return leftVal && rightVal
    case "or":
      return leftVal || rightVal
    case "xor":
      return leftVal !== rightVal
    case "implies":
      return !leftVal || rightVal
    case "iff":
      return leftVal === rightVal
    case "nand":
      return !(leftVal && rightVal)
    case "nor":
      return !(leftVal || rightVal)
  }
}

const TruthTableTool = () => {
  const [inputFormula, setInputFormula] = useState<string>("P -> (Q || R)")
  const [formulaError, setFormulaError] = useState<string | null>(null)
  const [parsedAST, setParsedAST] = useState<ASTNode | null>(null)
  const [variables, setVariables] = useState<string[]>([])
  const [subExpressions, setSubExpressions] = useState<ASTNode[]>([])
  const [valuations, setValuations] = useState<Record<string, boolean>[]>([])
  const [isTautology, setIsTautology] = useState(false)
  const [isSatisfiable, setIsSatisfiable] = useState(false)
  const [isContradiction, setIsContradiction] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const operators = [
    { label: "¬ NOT", symbol: "¬", value: "¬" },
    { label: "∧ AND", symbol: "∧", value: "∧" },
    { label: "∨ OR", symbol: "∨", value: "∨" },
    { label: "⊕ XOR", symbol: "⊕", value: "⊕" },
    { label: "⇒ IMPLIES", symbol: "⇒", value: "⇒" },
    { label: "⇔ IFF", symbol: "⇔", value: "⇔" },
    { label: "⊼ NAND", symbol: "⊼", value: "⊼" },
    { label: "⊽ NOR", symbol: "⊽", value: "⊽" },
  ]

  useEffect(() => {
    if (!inputFormula.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setParsedAST(null)
      setFormulaError(null)
      setVariables([])
      setSubExpressions([])
      setValuations([])
      return
    }

    try {
      const tokens = tokenize(inputFormula)
      const parser = new Parser(tokens)
      const ast = parser.parse()

      setParsedAST(ast)
      setFormulaError(null)

      const vars = collectVariables(ast)
      setVariables(vars)

      // Collect intermediate expressions, remove duplicates based on their string representation, and sort by complexity size
      const subExprs = collectSubExpressions(ast)
      const uniqueExprs = new Map<string, ASTNode>()
      subExprs.forEach((node) => {
        uniqueExprs.set(stringify(node), node)
      })
      const sortedUniqueExprs = Array.from(uniqueExprs.values()).sort(
        (a, b) => getASTSize(a) - getASTSize(b)
      )
      setSubExpressions(sortedUniqueExprs)

      // Generate valuations
      const numVars = vars.length
      const numRows = Math.pow(2, numVars)
      const valList: Record<string, boolean>[] = []

      let trueCount = 0

      for (let i = 0; i < numRows; i++) {
        const env: Record<string, boolean> = {}
        for (let j = 0; j < numVars; j++) {
          const bit = (i >> (numVars - 1 - j)) & 1
          env[vars[j]] = bit === 0 // 0 bit is true, 1 bit is false (standard descending logic table format)
        }
        valList.push(env)

        const finalResult = evaluate(ast, env)
        if (finalResult) {
          trueCount++
        }
      }

      setValuations(valList)
      setIsTautology(trueCount === numRows)
      setIsSatisfiable(trueCount > 0)
      setIsContradiction(trueCount === 0)
    } catch (err: unknown) {
      setParsedAST(null)
      setFormulaError((err as Error).message)
      setVariables([])
      setSubExpressions([])
      setValuations([])
    }
  }, [inputFormula])

  const insertOperator = (op: string) => {
    const inputEl = inputRef.current
    if (!inputEl) return

    const start = inputEl.selectionStart ?? 0
    const end = inputEl.selectionEnd ?? 0
    const val = inputFormula
    const newVal = val.substring(0, start) + op + val.substring(end)
    setInputFormula(newVal)

    // Focus back and set selection cursor
    setTimeout(() => {
      inputEl.focus()
      inputEl.setSelectionRange(start + op.length, start + op.length)
    }, 0)
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Logic Truth Table Generator</CardTitle>
          <CardDescription>
            Enter a propositional logic formula to parse it, evaluate it, and
            generate its truth table step-by-step.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {/* Toolbar */}
          <div className="flex flex-wrap gap-1">
            {operators.map((op) => (
              <Button
                key={op.label}
                variant="outline"
                size="sm"
                className="h-8 font-mono text-xs font-bold"
                onClick={() => insertOperator(op.value)}
              >
                {op.label}
              </Button>
            ))}
          </div>

          {/* Input Field */}
          <Field>
            <FieldLabel htmlFor="formula-input">Formula Input</FieldLabel>
            <Input
              id="formula-input"
              ref={inputRef}
              placeholder="e.g. (P || Q) && !R"
              value={inputFormula}
              onChange={(e) => setInputFormula(e.target.value)}
              className="font-mono text-sm"
            />
            <FieldDescription>
              Type using logic symbols or common keyboard characters:{" "}
              <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs">
                !
              </code>{" "}
              for NOT,{" "}
              <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs">
                &amp;
              </code>{" "}
              for AND,{" "}
              <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs">
                |
              </code>{" "}
              for OR,{" "}
              <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs">
                -&gt;
              </code>{" "}
              for IMPLIES, and{" "}
              <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-xs">
                &lt;-&gt;
              </code>{" "}
              for IFF.
            </FieldDescription>
          </Field>

          {/* Validation Alert */}
          {parsedAST && !formulaError && (
            <Alert
              variant="default"
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-400"
            >
              <div className="flex items-center gap-2">
                <IconCheck className="size-4 text-emerald-500" />
                <div>
                  <AlertTitle className="font-semibold text-emerald-900 dark:text-emerald-300">
                    Valid Expression
                  </AlertTitle>
                  <AlertDescription className="text-emerald-800/90 dark:text-emerald-400/90">
                    Parsed successfully as:{" "}
                    <span className="font-mono font-bold">
                      {stringify(parsedAST)}
                    </span>
                  </AlertDescription>
                </div>
              </div>
            </Alert>
          )}

          {formulaError && (
            <Alert variant="destructive">
              <div className="flex items-center gap-2">
                <IconAlertCircle className="size-4" />
                <div>
                  <AlertTitle>Syntax Error</AlertTitle>
                  <AlertDescription>{formulaError}</AlertDescription>
                </div>
              </div>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Analysis Badges */}
      {parsedAST && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card
            className={
              isTautology ? "border-emerald-500/50 bg-emerald-500/5" : ""
            }
          >
            <CardHeader className="p-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Check: Tautology
                </CardTitle>
                <Badge variant={isTautology ? "default" : "secondary"}>
                  {isTautology ? "Yes" : "No"}
                </Badge>
              </div>
              <CardDescription className="mt-1 text-xs">
                A formula is a <strong>tautology</strong> if it is True for all
                possible valuations.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card
            className={
              isSatisfiable && !isTautology
                ? "border-sky-500/50 bg-sky-500/5"
                : ""
            }
          >
            <CardHeader className="p-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Check: Satisfiable
                </CardTitle>
                <Badge variant={isSatisfiable ? "default" : "secondary"}>
                  {isSatisfiable ? "Yes" : "No"}
                </Badge>
              </div>
              <CardDescription className="mt-1 text-xs">
                A formula is <strong>satisfiable</strong> if it is True for at
                least one valuation.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card
            className={
              isContradiction ? "border-destructive/50 bg-destructive/5" : ""
            }
          >
            <CardHeader className="p-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Check: Contradiction
                </CardTitle>
                <Badge variant={isContradiction ? "destructive" : "secondary"}>
                  {isContradiction ? "Yes" : "No"}
                </Badge>
              </div>
              <CardDescription className="mt-1 text-xs">
                A formula is a <strong>contradiction</strong> if it is False for
                all valuations (not satisfiable).
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      )}

      {/* Truth Table display */}
      {parsedAST && valuations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Truth Table</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  {/* Variables */}
                  {variables.map((v) => (
                    <TableHead
                      key={v}
                      className="bg-muted/40 text-center font-mono font-bold"
                    >
                      {v}
                    </TableHead>
                  ))}
                  {/* Intermediate Sub-Expressions */}
                  {subExpressions.map((expr, index) => {
                    const isFinal = index === subExpressions.length - 1
                    return (
                      <TableHead
                        key={index}
                        className={`text-center font-mono ${
                          isFinal
                            ? "border-x border-primary/20 bg-primary/5 font-bold text-primary"
                            : ""
                        }`}
                      >
                        {stringify(expr)}
                      </TableHead>
                    )
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {valuations.map((env, rowIndex) => (
                  <TableRow key={rowIndex} className="hover:bg-muted/40">
                    {/* Valuations for Variables */}
                    {variables.map((v) => (
                      <TableCell
                        key={v}
                        className="text-center font-mono font-medium"
                      >
                        {env[v] ? (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            T
                          </span>
                        ) : (
                          <span className="font-semibold text-muted-foreground">
                            F
                          </span>
                        )}
                      </TableCell>
                    ))}
                    {/* Valuations for Sub-Expressions */}
                    {subExpressions.map((expr, exprIndex) => {
                      const exprVal = evaluate(expr, env)
                      const isFinal = exprIndex === subExpressions.length - 1
                      return (
                        <TableCell
                          key={exprIndex}
                          className={`text-center font-mono ${
                            isFinal
                              ? "border-x border-primary/20 bg-primary/5"
                              : ""
                          }`}
                        >
                          {exprVal ? (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              T
                            </span>
                          ) : (
                            <span className="font-bold text-red-500">F</span>
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default TruthTableTool
