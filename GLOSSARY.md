# Badag

A TypeScript toolkit for defining DAGs, running them on Cloudflare Workers, and inspecting runs in a dashboard. Definitions compile to plain data; execution belongs to the runtime.

## Graph model

**Core**: The task-agnostic part of Badag: the graph primitive and the DAG builder over it. Dialects, persistence, and execution are outside it. _Avoid_: graph package, DAG package, shared library

**Graph**: The task-agnostic structure of nodes and labeled edges, with ordering and structural checks. It does not know roles, presets, or implementations. _Avoid_: topology, network

**DAG**: A directed acyclic graph of nodes and execution dependencies. A DAG is a definition; executing one is a **Run**. _Avoid_: workflow, pipeline

**DAG builder**: The mutable form of a DAG while it is being defined, returned by `dag(key, meta)`. It carries the DAG's metadata, node definitions, and implementations until `build()` splits them into a **Built DAG**. _Avoid_: workflow builder, graph editor

**Built DAG**: The immutable result of a DAG builder: a **Graph spec** plus the implementation registry keyed by **Node key**. Later builder changes cannot alter it. _Avoid_: compiled DAG, artifact, bundle

**DAG id**: The identifier of a DAG. The graph layer requires only a non-empty key; the dialect applies its **DAG key convention** on top. _Avoid_: DAG name, dagName, workflow id

**Graph spec**: The pure-data, versioned description of a graph: spec version, DAG id, revision, nodes, and labeled edges. It is what persists, what a **Run** pins, and what the runtime replays. _Avoid_: snapshot, JSON dump, config

**Spec version**: The version of the graph spec's shape, so a stored spec can be migrated rather than guessed at. _Avoid_: schema version, format version

**Revision**: The content identity of one immutable graph definition, derived from its nodes and edges. Historical runs reference a revision. _Avoid_: version, build, snapshot

**Node**: One unit in a graph, identified by its key. A node is data in the spec; what it does lives in an **Implementation**. _Avoid_: vertex, step, job

**Node key**: The declared identifier of a node, unique within its graph. Nothing derives or rewrites it, and it is the join between a spec and an implementation. _Avoid_: id, name, slug, content hash, UUID

**Node type**: The open discriminator a node's config is interpreted under, stored as data. _Avoid_: kind, operator

**Node config**: The JSON object stored on a node in the spec. Its keys are defined by the node's type or dialect; the graph layer stores them opaquely and never interprets them. _Avoid_: node options, settings, metadata

**Node description**: An optional human-readable label carried in node config. It is never identity and never a dependency reference. _Avoid_: name, title, alias, display label

**Node role**: What a node contributes at execution — compute, router, or waiter. A preset fixes the role of the nodes it defines. _Avoid_: task kind, task type, operator

**Compute node**: A node that executes work and produces a value. _Avoid_: regular task, operator

**Router node**: A node that selects route labels or targets non-adjacent nodes. It decides what runs and produces no business value of its own. _Avoid_: branch task, branch operator, switch

**Waiter node**: A node that suspends until a predicate, a timer, or an external event resumes it. _Avoid_: sensor, delay, poller

**Edge**: A directed requirement that an upstream node finish before a downstream node becomes ready. An edge may carry one route label. Cycles are invalid. _Avoid_: link, connection, dependency arrow

**Route label**: The string an edge carries so a router's selection can activate it. In the dialect a route label is the target node's key, so route selection and node identity share one vocabulary. _Avoid_: branch name, edge condition

**Activation policy**: The rule a node evaluates over the outcomes of its route-active incoming edges to decide whether it runs or is skipped. A **Trigger rule** is the dialect's name for one of these policies. _Avoid_: join rule, readiness rule

**Targeted node**: A node a router selected by node key rather than by route label; every incoming edge then counts as route-active for it. _Avoid_: explicit target, direct child

**Implementation**: The code registered for a node key — the callable and its optional output schema. Implementations are build-local and never part of the spec. _Avoid_: behavior, handler, executor, function

**Finding**: One problem reported by a check, carrying a code, the values involved, and a message. Structural findings come from the graph layer; dialect findings are composed by the caller. Distinct from an error: wiring throws, a check reports. _Avoid_: violation, error, issue, warning

**Graph check**: A read-only pass over a spec that returns findings instead of throwing. It is a pure function of the spec, so a graph loaded from storage and one built in memory cross the same seam. _Avoid_: validation, audit, lint, verification

## Dialects

**Dialect**: A definition vocabulary and syntax that compiles to the graph spec. It owns presets, notation, key conventions, and dialect findings; core never interprets dialect vocabulary, and the runtime sees only the shared node config contract. _Avoid_: adapter, flavor, frontend

**Preset**: A named definition form in a dialect that fixes one node type and role and produces a **Node definition**. _Avoid_: task kind, operator, template

**Node definition**: A node declared before it belongs to any DAG: a key, a type, config, an implementation, and optional options. A preset produces one. _Avoid_: task definition, task spec, template

**Node options**: The values a preset accepts — description, extra config, trigger rule, output schema, and preset-specific fields. They become node config and implementation; they are not stored as a unit. _Avoid_: task metadata, settings, attributes

**Preset config**: The part of node config a preset exposes — the keys it makes available and what they mean. It belongs to the preset, not the graph layer. _Avoid_: node options, settings

**Dialect finding**: A finding produced by a dialect's check beyond the graph layer's structural findings. _Avoid_: validation error, warning

## Dialect

Badag ships one dialect.

**Task preset**: A preset of a compute node that runs a callback and optionally declares an output schema. _Avoid_: task kind, regular task

**Output schema**: An optional Standard Schema declared on an implementation that types the value the node produces. The SDK never applies it at runtime; the runtime validates nothing. _Avoid_: result schema, return type

**Produced value**: The value a node yields, typed by its output schema. Without one the value is `unknown`. The runtime stores a node's produced value as its output. _Avoid_: result, return value, output

**Sensor task**: A preset of a waiter node that polls a predicate until it returns true. _Avoid_: poller, watcher

**Delay task**: A preset of a waiter node that waits for a fixed duration before completing. _Avoid_: sleep task, timer task

**Branch task**: A preset of a router node that chooses one or more route labels. _Avoid_: branch operator, switch

**Declared branch**: A route label listed in a branch preset's declared set, which must appear on an outgoing edge from the branch with no undeclared labels; an empty declaration is unconstrained. A declared branch names a target node, because a route label is that node's key. _Avoid_: branch target, branch child

**Short-circuit task**: A preset of a router node with two labels, run and skip; its targets are the nodes keyed run and skip. _Avoid_: gate, guard

**Trigger task**: A preset of a compute node that starts another DAG as a **Child run**. With `waitForCompletion`, it suspends until the child run finishes; otherwise it succeeds once the child run exists. A trigger that targets its own DAG is a **Self trigger**: valid to declare, impossible to execute. _Avoid_: child DAG task, launcher

**Trigger rule**: The dialect's name for an **Activation policy**, stored in node config. The runtime evaluates it. _Avoid_: readiness rule, run condition

**Wiring set**: A set of nodes treated as one side of dependency wiring; every node in the set is wired to every node in the adjacent set, while membership in the same set implies no edge between its nodes. Wiring requires nodes on both sides. _Avoid_: task group, group, batch, stage

**Wiring expression**: One dependency statement written in bitshift notation, such as `a >> b >> c`; it names nodes and the operators between them, and produces edges when the dialect parses it. _Avoid_: edge string, chain expression, flow statement

**Wiring notation**: The `>>` and `<<` syntax a wiring expression is written in, where `>>` points from the node on its left to the node on its right and `<<` points back. Operators evaluate left to right and each result is the left operand of the next. _Avoid_: bitshift syntax, arrow notation

**Operand**: One node or one wiring set inside a wiring expression. _Avoid_: argument, parameter, term

**Wiring step**: One validated edge between two wiring sets, derived from a wiring expression; `a >> b << c` yields two steps, `a -> b` and `c -> b`. _Avoid_: edge pair, link

**DAG key convention**: The key rule the dialect applies to DAG ids and node keys: Unicode letters and numbers, underscore, dot, and dash only, at most 250 characters, with no whitespace. _Avoid_: id rule, naming rule

**Duplicate declared branch**: The dialect finding for a branch preset that lists the same route label more than once. A repeated label activates the same edges, so the second listing states nothing. _Avoid_: repeated branch, duplicate branch

**Undeclared branch target**: The dialect finding for an outgoing edge from a branch whose label the branch never declared. _Avoid_: extra branch, unexpected branch

**Unrouted branch**: The dialect finding for a declared branch with no outgoing labeled edge. A branch preset that declares nothing is unconstrained, so it is never unrouted. _Avoid_: missing branch, incomplete branch, dangling branch

**Label-key mismatch**: The dialect finding for a labeled edge whose label is not the target node's key. Route labels and node keys are one vocabulary, so the two must match. _Avoid_: label drift, renamed edge

**Invalid declared branch**: The dialect finding for a declared branch that could never be a node key, such as an empty or whitespace-only label. _Avoid_: bad branch name, malformed branch

**Invalid node key**: The dialect finding for a node key that does not follow the DAG key convention. _Avoid_: bad task id, malformed task id

**Invalid DAG id**: The dialect finding for a DAG id that does not follow the DAG key convention. _Avoid_: bad DAG id, malformed DAG id

**Self trigger**: The dialect finding for a trigger preset whose target is the DAG that contains it. The declaration is legal, but running it would start a second copy of the same graph, so no scheduler can execute it. _Avoid_: recursive trigger, trigger loop

## Runtime

**Run**: One execution of one immutable graph revision. _Avoid_: job, attempt, workflow

**Child run**: A **Run** started by a **Trigger task** in a parent run. The parent link records the parent run and trigger node; trigger chains are depth-limited. _Avoid_: subrun, nested workflow

**Run status**: The lifecycle of a run: running, succeeded, failed, or cancelled. _Avoid_: workflow status

**Run snapshot**: The state of one run held by its **Orchestrator**: the run, one entry per node, and the run event log. _Avoid_: workflow, workflow snapshot

**DAG registry**: The set of compiled DAGs a Worker starts with, keyed by **DAG id**, with each DAG's built spec and implementations. _Avoid_: DAG catalog, module map

**Catalog**: The main D1 store of registered DAGs, their revisions, schedules, the run index, and access accounts. _Avoid_: main database, metadata store

**Orchestrator**: The per-run Durable Object that owns a **Run snapshot**, advances its nodes, persists its events, and mirrors terminal state back to the catalog. _Avoid_: runner, workflow engine

**Scheduler**: The singleton Durable Object that owns the cron alarm for all **Schedules** and starts one run per due slot. _Avoid_: cron worker, timer object

**Schedule**: A user-created five-field cron rule for one DAG, with a timezone and optional input, that creates a run at each occurrence. A schedule is data, not part of the DAG definition. _Avoid_: cron trigger, DAG schedule metadata

**Attempt**: One try at executing a node. A retry creates a new attempt; it does not change the node's outcome. _Avoid_: retry, execution

**Node status**: A node's position in a run: pending, running, succeeded, failed, skipped, or cancelled. _Avoid_: task status, phase

**Outcome**: The terminal result of a node — succeeded, failed, skipped, or cancelled. Activation policies evaluate upstream outcomes. _Avoid_: result status, state

**Active route**: The set of route labels the runtime is carrying toward downstream nodes, accumulated from every router selection. An edge is route-active when it is unlabeled or its label is active; activity survives a skipped upstream. A node with incoming edges and no route-active edge is skipped once every predecessor settles; a node with no incoming edges runs. _Avoid_: branch selection, chosen path

**Run event**: One append-only fact in a run's event log — a run or node transition, a route selection, or a node log line. Events are durable and replayable, and also streamed to live subscribers. _Avoid_: audit trail, workflow event

**Registration check**: The runtime's startup check that every registered DAG can execute: every node that needs code has it, runtime-read config keys are valid, and every trigger targets a registered DAG. _Avoid_: runtime validation, preflight

## Access

**Administrator**: An account with the admin role. The first account created by first-run setup is an administrator. _Avoid_: superuser, owner

**Setup key**: The one-time Worker secret that authorizes creating the first administrator account. _Avoid_: bootstrap password, admin token
