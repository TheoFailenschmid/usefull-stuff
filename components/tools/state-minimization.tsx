"use client"

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { cn } from "@/lib/utils"
import { useCallback, useEffect, useState } from "react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion"
import { Alert, AlertDescription, AlertTitle } from "../ui/alert"
import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { ButtonGroup } from "../ui/button-group"
import { Input } from "../ui/input"
import { Separator } from "../ui/separator"
import { Textarea } from "../ui/textarea"
import { TypographyInlineCode } from "../ui/typography"

type Cell = [string, string]

type MinimizationStep = {
  type: "unreachable" | "base" | "inductive" | "complete"
  title: string
  description: React.ReactNode
  markedPairs: [string, string][]
  unmarkedPairs: [string, string][]
  currentPair?: [string, string]
  sourceCells?: [string, string][]
  tableState: Record<string, string> // maps "stateA,stateB" -> mark (e.g., "0", "1", "", etc.)
  eqClasses?: string[][]
  minDFA?: {
    states: string[]
    alphabet: string[]
    startState: string
    acceptingStates: string[]
    transitions: Record<string, Record<string, string>>
  }
}

const defaultTransitionText = `A, 0 -> B
A, 1 -> C
B, 0 -> A
B, 1 -> D
C, 0 -> E
C, 1 -> F
D, 0 -> E
D, 1 -> F
E, 0 -> E
E, 1 -> F
F, 0 -> F
F, 1 -> F`

const StateMinimizationTool = () => {
  // Input fields state
  const [transitionText, setTransitionText] = useState<string>(
    defaultTransitionText
  )
  const [transitions, setTransitions] = useState<
    { state: string; symbol: string; target: string }[]
  >([
    { state: "A", symbol: "0", target: "B" },
    { state: "A", symbol: "1", target: "C" },
    { state: "B", symbol: "0", target: "A" },
    { state: "B", symbol: "1", target: "D" },
    { state: "C", symbol: "0", target: "E" },
    { state: "C", symbol: "1", target: "F" },
    { state: "D", symbol: "0", target: "E" },
    { state: "D", symbol: "1", target: "F" },
    { state: "E", symbol: "0", target: "E" },
    { state: "E", symbol: "1", target: "F" },
    { state: "F", symbol: "0", target: "F" },
    { state: "F", symbol: "1", target: "F" },
  ])
  const [startState, setStartState] = useState<string>("A")
  const [acceptingStatesInput, setAcceptingStatesInput] =
    useState<string>("C, D, E")
  const [acceptingStates, setAcceptingStates] = useState<string[]>([
    "C",
    "D",
    "E",
  ])
  const [states, setStates] = useState<string[]>(["A", "B", "C", "D", "E", "F"])
  const [alphabet, setAlphabet] = useState<string[]>(["0", "1"])

  // Algorithm execution state
  const [isRunning, setIsRunning] = useState<boolean>(false)
  const [hasRun, setHasRun] = useState<boolean>(false)
  const [steps, setSteps] = useState<MinimizationStep[]>([])
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0)

  const [highlightCell, setHighlightCell] = useState<Cell | null>(null)
  const [sourceCells, setSourceCells] = useState<Cell[]>([])

  // Parse transitions on text changes (dynamic symbol extraction)
  const handleTransitionsChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const text = e.target.value
    setTransitionText(text)

    const lines = text.split("\n")
    const newTransitions: { state: string; symbol: string; target: string }[] =
      []
    const extractedStates = new Set<string>()
    const extractedAlphabet = new Set<string>()

    lines.forEach((line) => {
      if (!line.includes("->")) {
        return
      }

      const [lhs, rhs] = line.split("->").map((part) => part.trim())
      if (!lhs || !rhs) return

      const parts = lhs
        .split(/[\s,]+/)
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
      if (parts.length < 2) return

      const state = parts[0]
      const symbol = parts[1]
      const target = rhs

      newTransitions.push({ state, symbol, target })
      extractedStates.add(state)
      extractedStates.add(target)
      extractedAlphabet.add(symbol)
    })

    setTransitions(newTransitions)
    setStates(Array.from(extractedStates).sort((a, b) => a.localeCompare(b)))
    setAlphabet(
      Array.from(extractedAlphabet).sort((a, b) => a.localeCompare(b))
    )

    // Reset steps when input changes
    setSteps([])
    setCurrentStepIndex(0)
    setIsRunning(false)
    setHasRun(false)
    setHighlightCell(null)
    setSourceCells([])
  }

  const handleStartStateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setStartState(e.target.value.trim())
    setSteps([])
    setCurrentStepIndex(0)
    setIsRunning(false)
    setHasRun(false)
    setHighlightCell(null)
    setSourceCells([])
  }

  const handleAcceptingStatesChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const text = e.target.value
    setAcceptingStatesInput(text)
    const list = text
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
    setAcceptingStates(list)
    setSteps([])
    setCurrentStepIndex(0)
    setIsRunning(false)
    setHasRun(false)
    setHighlightCell(null)
    setSourceCells([])
  }

  // Reachable states BFS helper
  const getReachableStates = (
    start: string,
    statesList: string[],
    alphabetList: string[],
    transMap: Record<string, Record<string, string>>
  ) => {
    const visited = new Set<string>()
    const queue = [start]
    visited.add(start)

    while (queue.length > 0) {
      const current = queue.shift()!
      alphabetList.forEach((symbol) => {
        const target = transMap[current]?.[symbol]
        if (target && statesList.includes(target) && !visited.has(target)) {
          visited.add(target)
          queue.push(target)
        }
      })
    }

    return visited
  }

  // Run the state minimization algorithm
  const initializeAlgorithm = useCallback(() => {
    const uniqueStates = Array.from(new Set(states))
    const uniqueAlphabet = Array.from(new Set(alphabet))

    if (uniqueStates.length === 0) {
      alert("Please define transition rules to extract states.")
      return
    }
    if (uniqueAlphabet.length === 0) {
      alert("Please define transition rules to extract alphabet symbols.")
      return
    }
    if (!uniqueStates.includes(startState)) {
      alert(
        `Start state '${startState}' is not in the set of states: {${uniqueStates.join(", ")}}`
      )
      return
    }

    const stepsList: MinimizationStep[] = []

    // Lookup map: state -> symbol -> target
    const transMap: Record<string, Record<string, string>> = {}
    transitions.forEach(({ state, symbol, target }) => {
      if (!transMap[state]) {
        transMap[state] = {}
      }
      transMap[state][symbol] = target
    })

    // 1. Identify Reachable States
    const reachableSet = getReachableStates(
      startState,
      uniqueStates,
      uniqueAlphabet,
      transMap
    )
    const reachableList = uniqueStates.filter((s) => reachableSet.has(s))
    const unreachableList = uniqueStates.filter((s) => !reachableSet.has(s))

    stepsList.push({
      type: "unreachable",
      title: "Eliminate Unreachable States",
      description: (
        <div>
          We start by finding all states reachable from the start state{" "}
          <Badge
            variant="outline"
            className="mx-0.5 border-primary font-bold text-primary"
          >
            {startState}
          </Badge>{" "}
          using Breadth-First Search (BFS).
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Reachable states:{" "}
              {reachableList.map((s) => (
                <Badge
                  key={s}
                  variant="secondary"
                  className="mx-0.5 font-semibold"
                >
                  {s}
                </Badge>
              ))}
            </li>
            {unreachableList.length > 0 && (
              <li>
                Unreachable states:{" "}
                {unreachableList.map((s) => (
                  <Badge
                    key={s}
                    variant="destructive"
                    className="mx-0.5 font-semibold"
                  >
                    {s}
                  </Badge>
                ))}
              </li>
            )}
          </ul>
          <div className="mt-3">
            {unreachableList.length > 0
              ? "The unreachable states cannot affect the language recognized by the DFA, so they are eliminated from further consideration."
              : "All states are reachable, so no states need to be eliminated."}
          </div>
        </div>
      ),
      markedPairs: [],
      unmarkedPairs: [],
      tableState: {},
    })

    const M = reachableList.length
    if (M < 2) {
      stepsList.push({
        type: "complete",
        title: "Minimized DFA Complete",
        description: (
          <div>
            There is only {M} reachable state left. A DFA with fewer than 2
            states cannot be minimized further.
          </div>
        ),
        markedPairs: [],
        unmarkedPairs: [],
        tableState: {},
        eqClasses: M === 1 ? [[reachableList[0]]] : [],
        minDFA: {
          states: reachableList,
          alphabet: uniqueAlphabet,
          startState,
          acceptingStates: acceptingStates.filter((s) => reachableSet.has(s)),
          transitions: transMap,
        },
      })

      setSteps(stepsList)
      setCurrentStepIndex(0)
      setIsRunning(false)
      setHasRun(true)
      setHighlightCell(null)
      setSourceCells([])
      return
    }

    const getPairKey = (p: string, q: string) => [p, q].sort().join(",")

    // Generate all pairs for reachable states
    const allPairs: [string, string][] = []
    for (let i = 1; i < M; i++) {
      for (let j = 0; j < i; j++) {
        allPairs.push([reachableList[i], reachableList[j]])
      }
    }

    const currentTableState: Record<string, string> = {}
    allPairs.forEach(([p, q]) => {
      currentTableState[getPairKey(p, q)] = ""
    })

    // 2. Base Step: 0-distinguishability (one accepting, one not)
    const baseMarked: [string, string][] = []
    const reachAccepting = new Set(
      acceptingStates.filter((s) => reachableSet.has(s))
    )

    allPairs.forEach(([p, q]) => {
      const pIsAccepting = reachAccepting.has(p)
      const qIsAccepting = reachAccepting.has(q)
      if (pIsAccepting !== qIsAccepting) {
        currentTableState[getPairKey(p, q)] = "0"
        baseMarked.push([p, q])
      }
    })

    stepsList.push({
      type: "base",
      title: "Base Step: 0-Distinguishability",
      description: (
        <div>
          We mark all pairs{" "}
          <span className="text-xs font-semibold">&#123;p, q&#125;</span> where
          one state is accepting and the other is non-accepting.
          <div className="mt-2">
            These states are 0-distinguishable because they behave differently
            on the empty string ε (one accepts it, the other rejects it).
          </div>
          <div className="mt-3 text-xs font-semibold">
            Marked pairs (marked with &apos;0&apos;):
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {baseMarked.length > 0 ? (
              baseMarked.map(([p, q]) => (
                <span
                  key={`${p}-${q}`}
                  className="inline-flex items-center rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-xs font-bold text-destructive dark:bg-destructive/20 dark:text-red-300"
                >
                  &#123;{p}, {q}&#125;
                </span>
              ))
            ) : (
              <span className="text-xs text-muted-foreground italic">None</span>
            )}
          </div>
        </div>
      ),
      markedPairs: [...baseMarked],
      unmarkedPairs: allPairs.filter(
        ([p, q]) => currentTableState[getPairKey(p, q)] === ""
      ),
      tableState: { ...currentTableState },
    })

    // 3. Inductive Steps (k-Distinguishability)
    let changed = true
    let k = 1

    while (changed) {
      changed = false
      const unmarkedAtStart = allPairs.filter(
        ([p, q]) => currentTableState[getPairKey(p, q)] === ""
      )

      // Keep track of which pairs were already marked *before* this pass started
      const markedAtStartOfPass = new Set(
        allPairs
          .filter(([p, q]) => {
            const mark = currentTableState[getPairKey(p, q)]
            return mark !== "" && parseInt(mark, 10) < k
          })
          .map(([p, q]) => getPairKey(p, q))
      )

      for (const [p, q] of unmarkedAtStart) {
        // If already marked in this pass, skip
        if (currentTableState[getPairKey(p, q)] !== "") continue

        let pairMarked = false

        for (const symbol of uniqueAlphabet) {
          const pNext = transMap[p]?.[symbol] || ""
          const qNext = transMap[q]?.[symbol] || ""

          if (pNext && qNext && pNext !== qNext) {
            const nextKey = getPairKey(pNext, qNext)

            if (markedAtStartOfPass.has(nextKey)) {
              const nextMark = currentTableState[nextKey]
              currentTableState[getPairKey(p, q)] = `${k}`
              changed = true
              pairMarked = true

              stepsList.push({
                type: "inductive",
                title: `Pass ${k}: Distinguish {${p}, ${q}}`,
                description: (
                  <div>
                    We can distinguish the pair{" "}
                    <span className="mx-0.5 inline-flex items-center rounded border border-yellow-500 bg-yellow-100 px-1.5 py-0.5 text-xs font-bold text-yellow-950 dark:border-yellow-400 dark:bg-yellow-950/70 dark:text-yellow-100">
                      &#123;{p}, {q}&#125;
                    </span>{" "}
                    at pass {k} because under the symbol{" "}
                    <TypographyInlineCode className="text-xs">
                      {symbol}
                    </TypographyInlineCode>
                    :
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      <li>
                        State{" "}
                        <TypographyInlineCode className="text-xs">
                          {p}
                        </TypographyInlineCode>{" "}
                        transitions to{" "}
                        <TypographyInlineCode className="text-xs">
                          {pNext}
                        </TypographyInlineCode>
                      </li>
                      <li>
                        State{" "}
                        <TypographyInlineCode className="text-xs">
                          {q}
                        </TypographyInlineCode>{" "}
                        transitions to{" "}
                        <TypographyInlineCode className="text-xs">
                          {qNext}
                        </TypographyInlineCode>
                      </li>
                    </ul>
                    <div className="mt-3">
                      The target pair{" "}
                      <span className="mx-0.5 inline-flex items-center rounded border border-pink-500 bg-pink-100 px-1.5 py-0.5 text-xs font-bold text-pink-950 dark:border-pink-400 dark:bg-pink-950/70 dark:text-pink-100">
                        &#123;{pNext}, {qNext}&#125;
                      </span>{" "}
                      is already marked (distinguished at pass {nextMark}).
                    </div>
                    <div className="mt-3 font-semibold">
                      Therefore, we mark{" "}
                      <span className="mx-0.5 inline-flex items-center rounded border border-yellow-500 bg-yellow-100 px-1.5 py-0.5 text-xs font-bold text-yellow-950 dark:border-yellow-400 dark:bg-yellow-950/70 dark:text-yellow-100">
                        &#123;{p}, {q}&#125;
                      </span>{" "}
                      with &apos;{k}&apos;.
                    </div>
                  </div>
                ),
                currentPair: [p, q],
                sourceCells: [[pNext, qNext]],
                markedPairs: allPairs.filter(
                  ([x, y]) => currentTableState[getPairKey(x, y)] !== ""
                ),
                unmarkedPairs: allPairs.filter(
                  ([x, y]) => currentTableState[getPairKey(x, y)] === ""
                ),
                tableState: { ...currentTableState },
              })
              break
            }
          }
        }

        // If we checked all symbols and couldn't mark it, we STILL add an unsuccessful check step
        if (!pairMarked) {
          stepsList.push({
            type: "inductive",
            title: `Pass ${k}: Check {${p}, ${q}} (No Mark)`,
            description: (
              <div>
                We check if we can distinguish the pair{" "}
                <span className="mx-0.5 inline-flex items-center rounded border border-yellow-500 bg-yellow-100 px-1.5 py-0.5 text-xs font-bold text-yellow-950 dark:border-yellow-400 dark:bg-yellow-950/70 dark:text-yellow-100">
                  &#123;{p}, {q}&#125;
                </span>{" "}
                at pass {k}:
                <div className="mt-2 flex flex-col gap-1 border border-input/30 bg-muted/20 p-2 text-[11px]">
                  {uniqueAlphabet.map((sym) => {
                    const pNext = transMap[p]?.[sym] || ""
                    const qNext = transMap[q]?.[sym] || ""
                    if (!pNext || !qNext) {
                      return (
                        <div key={sym}>
                          • Under symbol &apos;{sym}&apos;: transition is
                          undefined.
                        </div>
                      )
                    }
                    if (pNext === qNext) {
                      return (
                        <div key={sym}>
                          • Under &apos;{sym}&apos;: both transition to
                          identical state{" "}
                          <TypographyInlineCode className="text-[10px]">
                            {pNext}
                          </TypographyInlineCode>{" "}
                          (cannot distinguish).
                        </div>
                      )
                    }
                    return (
                      <div key={sym}>
                        • Under &apos;{sym}&apos;: transitions to pair &#123;
                        {pNext}, {qNext}&#125; which is{" "}
                        <span className="text-muted-foreground italic">
                          not marked
                        </span>
                        .
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3 leading-relaxed">
                  Since no transitions lead to an already distinguished pair of
                  states, we{" "}
                  <span className="font-semibold text-destructive">
                    cannot mark
                  </span>{" "}
                  <span className="mx-0.5 inline-flex items-center rounded border border-yellow-500 bg-yellow-100 px-1.5 py-0.5 text-xs font-bold text-yellow-950 dark:border-yellow-400 dark:bg-yellow-950/70 dark:text-yellow-100">
                    &#123;{p}, {q}&#125;
                  </span>{" "}
                  in this pass.
                </div>
              </div>
            ),
            currentPair: [p, q],
            sourceCells: [],
            markedPairs: allPairs.filter(
              ([x, y]) => currentTableState[getPairKey(x, y)] !== ""
            ),
            unmarkedPairs: allPairs.filter(
              ([x, y]) => currentTableState[getPairKey(x, y)] === ""
            ),
            tableState: { ...currentTableState },
          })
        }
      }

      if (!changed) {
        stepsList.push({
          type: "inductive",
          title: `Pass ${k}: Complete (No New Marks)`,
          description: (
            <div>
              Checked all remaining unmarked pairs:
              <div className="mt-2 flex flex-wrap gap-1.5">
                {unmarkedAtStart.length > 0 ? (
                  unmarkedAtStart.map(([x, y]) => (
                    <span
                      key={`${x}-${y}`}
                      className="inline-flex items-center rounded border border-input bg-muted/40 px-1.5 py-0.5 text-xs font-semibold text-muted-foreground"
                    >
                      &#123;{x}, {y}&#125;
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground italic">
                    None (all pairs distinguished)
                  </span>
                )}
              </div>
              <div className="mt-3 leading-relaxed">
                Under any input symbol, none of these pairs transition to a pair
                of states that is already marked.
              </div>
              <div className="mt-3 font-semibold">
                Since no new marks were added during this entire pass, the
                marking loop terminates.
              </div>
            </div>
          ),
          markedPairs: allPairs.filter(
            ([x, y]) => currentTableState[getPairKey(x, y)] !== ""
          ),
          unmarkedPairs: [...unmarkedAtStart],
          tableState: { ...currentTableState },
        })
      } else {
        k++
      }
    }

    // 4. Construct Equivalence Classes
    const parent: Record<string, string> = {}
    reachableList.forEach((s) => {
      parent[s] = s
    })

    const find = (s: string): string => {
      if (!parent[s]) parent[s] = s
      if (parent[s] === s) return s
      return (parent[s] = find(parent[s]))
    }

    const union = (s1: string, s2: string) => {
      const root1 = find(s1)
      const root2 = find(s2)
      if (root1 !== root2) {
        parent[root1] = root2
      }
    }

    allPairs.forEach(([p, q]) => {
      if (currentTableState[getPairKey(p, q)] === "") {
        union(p, q)
      }
    })

    const classesMap: Record<string, string[]> = {}
    reachableList.forEach((s) => {
      const root = find(s)
      if (!classesMap[root]) {
        classesMap[root] = []
      }
      classesMap[root].push(s)
    })

    const eqClasses = Object.values(classesMap).map((c) => c.sort())
    eqClasses.sort((c1, c2) => {
      const idx1 = reachableList.indexOf(c1[0])
      const idx2 = reachableList.indexOf(c2[0])
      return idx1 - idx2
    })

    const classToName = (c: string[]) => c.join("")
    const minDFAStates = eqClasses.map((c) => classToName(c))

    const minDFATransitions: Record<string, Record<string, string>> = {}
    eqClasses.forEach((c) => {
      const stateName = classToName(c)
      minDFATransitions[stateName] = {}
      uniqueAlphabet.forEach((symbol) => {
        const rep = c[0]
        const repTarget = transMap[rep]?.[symbol] || ""
        const targetClass = eqClasses.find((tc) => tc.includes(repTarget))
        minDFATransitions[stateName][symbol] = targetClass
          ? classToName(targetClass)
          : ""
      })
    })

    const startClass = eqClasses.find((c) => c.includes(startState))
    const minDFAStart = startClass
      ? classToName(startClass)
      : eqClasses[0]
        ? classToName(eqClasses[0])
        : ""
    const minDFAAccepting = eqClasses
      .filter((c) => c.some((s) => reachAccepting.has(s)))
      .map((c) => classToName(c))

    stepsList.push({
      type: "complete",
      title: "Construct Minimized DFA",
      description: (
        <div>
          The unmarked cells in the table represent equivalent
          (indistinguishable) states. We group these equivalent states into
          equivalence classes:
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {eqClasses.map((c, idx) => (
              <li key={idx} className="text-xs">
                State class:{" "}
                <Badge variant="outline" className="mx-0.5 font-semibold">
                  &#123;{c.join(", ")}&#125;
                </Badge>
              </li>
            ))}
          </ul>
          <div className="mt-3 leading-relaxed">
            These equivalence classes become the states of our minimized DFA.
          </div>
        </div>
      ),
      markedPairs: allPairs.filter(
        ([x, y]) => currentTableState[getPairKey(x, y)] !== ""
      ),
      unmarkedPairs: allPairs.filter(
        ([x, y]) => currentTableState[getPairKey(x, y)] === ""
      ),
      tableState: { ...currentTableState },
      eqClasses,
      minDFA: {
        states: minDFAStates,
        alphabet: uniqueAlphabet,
        startState: minDFAStart,
        acceptingStates: minDFAAccepting,
        transitions: minDFATransitions,
      },
    })

    setSteps(stepsList)
    setCurrentStepIndex(0)
    setIsRunning(false)
    setHasRun(true)
    setHighlightCell(null)
    setSourceCells([])
  }, [states, alphabet, startState, acceptingStates, transitions])

  // Playback Navigation
  const goToNextStep = () => {
    setCurrentStepIndex((current) => Math.min(current + 1, steps.length))
  }

  const goToPreviousStep = () => {
    setCurrentStepIndex((current) => Math.max(current - 1, 0))
  }

  // Update highlights dynamically based on step index
  useEffect(() => {
    if (currentStepIndex === 0 || steps.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHighlightCell(null)
      setSourceCells([])
      return
    }

    const step = steps[currentStepIndex - 1]
    if (!step) {
      return
    }

    if (step.currentPair) {
      setHighlightCell(step.currentPair)
    } else {
      setHighlightCell(null)
    }

    if (step.sourceCells) {
      setSourceCells(step.sourceCells)
    } else {
      setSourceCells([])
    }
  }, [currentStepIndex, steps])

  // Auto-play loop
  useEffect(() => {
    if (!isRunning) {
      return
    }

    if (currentStepIndex >= steps.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsRunning(false)
      return
    }

    const timer = setTimeout(() => {
      goToNextStep()
    }, 1000)

    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, currentStepIndex, steps.length])

  // Setup reachable states for layout
  const transMap: Record<string, Record<string, string>> = {}
  transitions.forEach(({ state, symbol, target }) => {
    if (!transMap[state]) {
      transMap[state] = {}
    }
    transMap[state][symbol] = target
  })
  const reachableSet = getReachableStates(
    startState,
    states,
    alphabet,
    transMap
  )
  const reachableStates = states.filter((s) => reachableSet.has(s))

  // Determine which marks are visible at the current playback step index
  const getVisibleTableState = () => {
    if (currentStepIndex === 0 || steps.length === 0) {
      return {}
    }
    const step = steps[currentStepIndex - 1]
    return step ? step.tableState : {}
  }

  const visibleTableState = getVisibleTableState()

  return (
    <div>
      {/* Transitions Textarea Input */}
      <Field>
        <FieldLabel htmlFor="input-transitions">Transitions</FieldLabel>
        <Textarea
          id="input-transitions"
          value={transitionText}
          placeholder="A, 0 -> B"
          onChange={handleTransitionsChange}
          rows={10}
        />
        <FieldDescription>
          List all transition rules of the DFA in the form:{" "}
          <TypographyInlineCode className="text-xs">
            State, Symbol -&gt; TargetState
          </TypographyInlineCode>
        </FieldDescription>
      </Field>

      {/* Start State Input */}
      <Field className="mt-4">
        <FieldLabel htmlFor="input-starting">Starting State</FieldLabel>
        <Input
          id="input-starting"
          placeholder="A"
          value={startState}
          onChange={handleStartStateChange}
        />
        <FieldDescription>The starting state of your DFA</FieldDescription>
      </Field>

      {/* Accepting States Input */}
      <Field className="mt-4">
        <FieldLabel htmlFor="input-accepting">Accepting States</FieldLabel>
        <Input
          id="input-accepting"
          placeholder="C, D, E"
          value={acceptingStatesInput}
          onChange={handleAcceptingStatesChange}
        />
        <FieldDescription>
          List all accepting (final) states of the DFA, separated by commas
        </FieldDescription>
      </Field>

      {/* Symbol/State Definitions overrides Accordion */}
      <Accordion type="single" collapsible className="mt-4 border px-4">
        <AccordionItem value="states-override">
          <AccordionTrigger>State & Alphabet Definitions</AccordionTrigger>
          <AccordionContent>
            <Alert variant="destructive">
              <AlertTitle>Automatic Extraction</AlertTitle>
              <AlertDescription>
                The tool will try to automatically extract states and alphabet
                symbols from the transition rules, but you can also specify them
                manually here if you want to. Make sure they are consistent with
                the transition rules you provided.
              </AlertDescription>
            </Alert>

            <Field className="mt-4">
              <FieldLabel htmlFor="override-states">States Override</FieldLabel>
              <Input
                id="override-states"
                placeholder="A,B,C,D"
                value={states.join(",")}
                onChange={(e) =>
                  setStates(e.target.value.split(",").map((s) => s.trim()))
                }
              />
              <FieldDescription>
                List all states of the DFA, separated by commas
              </FieldDescription>
            </Field>

            <Field className="mt-4">
              <FieldLabel htmlFor="override-alphabet">
                Alphabet Override
              </FieldLabel>
              <Input
                id="override-alphabet"
                placeholder="0,1"
                value={alphabet.join(",")}
                onChange={(e) =>
                  setAlphabet(e.target.value.split(",").map((s) => s.trim()))
                }
              />
              <FieldDescription>
                List all alphabet symbols, separated by commas
              </FieldDescription>
            </Field>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <Separator className="my-8" />

      {/* Playback Controls */}
      <div className="mb-4 flex gap-2">
        <ButtonGroup className="w-full gap-2">
          <Button
            onClick={initializeAlgorithm}
            variant="default"
            className="grow"
          >
            Initialize Algorithm
          </Button>
          <Button
            onClick={goToNextStep}
            variant="secondary"
            disabled={currentStepIndex >= steps.length}
            className="grow"
          >
            Next Step
          </Button>
          <Button
            onClick={goToPreviousStep}
            disabled={currentStepIndex === 0}
            variant="outline"
            className="grow"
          >
            Previous Step
          </Button>
          <Button
            onClick={() => setIsRunning(!isRunning)}
            disabled={steps.length === 0}
            variant="destructive"
            className="grow"
          >
            {isRunning ? "Pause" : "Auto Step"}
          </Button>
        </ButtonGroup>
      </div>

      <div className="m-2 text-sm text-gray-600 dark:text-gray-400">
        Steps: {currentStepIndex} / {steps.length}
      </div>

      {/* Main Execution Result Display */}
      {hasRun && steps.length > 0 && reachableStates.length >= 2 && (
        <div className="mb-4 flex flex-col gap-4 overflow-x-auto md:flex-row">
          {/* Explanation Alert Box */}
          {currentStepIndex > 0 && steps[currentStepIndex - 1] && (
            <Alert className="h-full min-w-[280px] flex-1" variant="default">
              <AlertTitle className="flex items-center justify-between border-b pb-1 font-semibold">
                <span>{steps[currentStepIndex - 1].title}</span>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {steps[currentStepIndex - 1].type} Step
                </Badge>
              </AlertTitle>
              <AlertDescription className="mt-3 h-full">
                <div className="font-sans text-xs leading-relaxed">
                  {steps[currentStepIndex - 1].description}
                </div>

                {/* If final step, show Equivalence classes and Minimized DFA transition table */}
                {steps[currentStepIndex - 1].type === "complete" &&
                  steps[currentStepIndex - 1].minDFA && (
                    <div className="mt-4 flex flex-col gap-3 border-t pt-3">
                      <div className="flex items-center justify-between border bg-muted/20 p-2">
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          Reduction:
                        </span>
                        <span className="text-xs font-bold">
                          {states.length} states →{" "}
                          {steps[currentStepIndex - 1].minDFA?.states.length}{" "}
                          states
                          <span className="ml-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                            (-
                            {Math.round(
                              ((states.length -
                                (steps[currentStepIndex - 1].minDFA?.states
                                  .length || 0)) /
                                states.length) *
                                100
                            )}
                            %)
                          </span>
                        </span>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[10px] font-semibold text-muted-foreground">
                          Equivalence Classes:
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {steps[currentStepIndex - 1].eqClasses?.map(
                            (c, idx) => (
                              <Badge
                                key={idx}
                                variant="outline"
                                className="rounded-none text-[10px] font-semibold"
                              >
                                &#123;{c.join(", ")}&#125;
                              </Badge>
                            )
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 text-[10px] font-semibold text-muted-foreground">
                          Minimized DFA Transitions:
                        </div>
                        <div className="overflow-x-auto border">
                          <table className="w-full border-collapse">
                            <thead>
                              <tr className="border-b bg-muted/40 text-[9px] font-semibold text-muted-foreground">
                                <th className="px-2 py-1 text-left">State</th>
                                {steps[
                                  currentStepIndex - 1
                                ].minDFA?.alphabet.map((symbol) => (
                                  <th
                                    key={symbol}
                                    className="px-2 py-1 text-center"
                                  >
                                    under &apos;{symbol}&apos;
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y text-[9px]">
                              {steps[currentStepIndex - 1].minDFA?.states.map(
                                (state) => (
                                  <tr key={state}>
                                    <td className="flex items-center gap-1 px-2 py-1 font-semibold">
                                      <span>{state}</span>
                                      {state ===
                                        steps[currentStepIndex - 1].minDFA
                                          ?.startState && (
                                        <Badge
                                          variant="outline"
                                          className="border-primary px-0.5 py-0 text-[8px] text-primary"
                                        >
                                          Start
                                        </Badge>
                                      )}
                                      {steps[
                                        currentStepIndex - 1
                                      ].minDFA?.acceptingStates.includes(
                                        state
                                      ) && (
                                        <Badge
                                          variant="default"
                                          className="bg-emerald-600 px-0.5 py-0 text-[8px] font-semibold text-white hover:bg-emerald-600"
                                        >
                                          Final
                                        </Badge>
                                      )}
                                    </td>
                                    {steps[
                                      currentStepIndex - 1
                                    ].minDFA?.alphabet.map((symbol) => (
                                      <td
                                        key={symbol}
                                        className="px-2 py-1 text-center"
                                      >
                                        {
                                          steps[currentStepIndex - 1].minDFA
                                            ?.transitions[state]?.[symbol]
                                        }
                                      </td>
                                    ))}
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
              </AlertDescription>
            </Alert>
          )}

          {/* Moore's Table Filling Grid */}
          {currentStepIndex > 0 &&
            steps[currentStepIndex - 1]?.type !== "unreachable" && (
              <div className="inline-block border">
                <table className="border-collapse">
                  <thead>
                    <tr>
                      <th className="border bg-muted/15 px-3 py-2"></th>
                      {reachableStates.slice(0, -1).map((s) => (
                        <th
                          key={s}
                          className="border bg-muted/20 px-3 py-2 text-center text-xs font-semibold"
                        >
                          <div className="">{s}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reachableStates.slice(1).map((rowState, rowIndex) => {
                      const actualRowIdx = rowIndex + 1

                      return (
                        <tr key={rowState}>
                          <td className="border bg-muted/20 px-3 py-2 text-center text-xs font-semibold">
                            {rowState}
                          </td>
                          {reachableStates
                            .slice(0, -1)
                            .map((colState, colIndex) => {
                              const isCellValid = colIndex < actualRowIdx

                              if (!isCellValid) {
                                return (
                                  <td
                                    key={colState}
                                    className="border-0 bg-[repeating-linear-gradient(45deg,_#f9f8f8_0,_#f9f8f8_1px,_transparent_0,_transparent_50%)] bg-[size:10px_10px] bg-fixed dark:bg-[repeating-linear-gradient(45deg,_#241f1d_0,_#241f1d_1px,_transparent_0,_transparent_50%)]"
                                  />
                                )
                              }

                              const isHighlighted =
                                highlightCell &&
                                ((highlightCell[0] === rowState &&
                                  highlightCell[1] === colState) ||
                                  (highlightCell[1] === rowState &&
                                    highlightCell[0] === colState))

                              const isSourceCell =
                                sourceCells &&
                                sourceCells.some(
                                  ([ps, qs]) =>
                                    (ps === rowState && qs === colState) ||
                                    (qs === rowState && ps === colState)
                                )

                              const pairKey = [rowState, colState]
                                .sort()
                                .join(",")
                              const mark = visibleTableState[pairKey]

                              return (
                                <td
                                  key={colState}
                                  className={cn(
                                    "relative aspect-square h-20 max-w-20 min-w-16 border px-2 py-2 text-center",
                                    isHighlighted
                                      ? "border-2 border-yellow-500 bg-yellow-100 dark:border-yellow-400 dark:bg-yellow-900"
                                      : isSourceCell
                                        ? "border-2 border-pink-400 bg-pink-100 dark:border-pink-400 dark:bg-pink-900"
                                        : mark !== undefined && mark !== ""
                                          ? "bg-muted/5"
                                          : "bg-white dark:bg-gray-900"
                                  )}
                                >
                                  {mark !== undefined && mark !== "" ? (
                                    <Badge
                                      className={cn(
                                        "rounded-xl border font-bold",
                                        mark === "0"
                                          ? "border-destructive/25 bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-red-300"
                                          : "border-primary/25 bg-primary/10 text-primary"
                                      )}
                                    >
                                      {mark}
                                    </Badge>
                                  ) : (
                                    <span className="text-xs font-normal text-muted-foreground/35">
                                      -
                                    </span>
                                  )}
                                </td>
                              )
                            })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      )}

      {/* If simple accepted/rejected or completion results are set */}
      {hasRun && steps.length > 0 && currentStepIndex === steps.length && (
        <div className="mb-4 rounded border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/20">
          <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
            ✓ DFA Minimization Complete
          </p>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
            The DFA has been minimized successfully. Total state count was
            reduced from {states.length} to{" "}
            {steps[steps.length - 1]?.minDFA?.states.length}.
          </p>
        </div>
      )}

      <Separator className="my-8" />
    </div>
  )
}

export default StateMinimizationTool
