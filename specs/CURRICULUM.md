# Curriculum design
Each original lesson includes learning objective, concise explanation, playable scenario, sample input/output, edge cases, optional hints, reference algorithm, complexity, deterministic tests and visualization trace. Use authored content, not scraped paid problems. Difficulty levels introductory/interview/advanced; no fake counts.

| Topic | Playable mission | Required edge cases |
|---|---|---|
| Arrays | Cargo inventory | empty, duplicates, negative values |
| Strings | Decode station signs | empty, repeated characters, declared encoding |
| Hash maps | Match parcels to IDs | collisions concept, absent keys |
| Two pointers | Pair cargo weights | no pair, duplicates |
| Sliding window | Sensor stream | k=1, k=n, invalid k |
| Binary search | Find a threshold | first/last, absent, monotonic predicate |
| Sorting | Factory scheduler | sorted, reverse, equal keys |
| Linked list | Repair conveyor chain | empty, single, cycle policy |
| Stack | Validate gate sequences | nested, invalid, empty |
| Queue/deque | Dispatch center | underflow, wraparound |
| Recursion/backtracking | Explore a puzzle vault | no solution, multiple solutions |
| Trees/BST | Archive search | skew, duplicates policy, null |
| Heaps | Emergency dispatch | ties, empty, capacity |
| BFS/DFS | Rescue maze | unreachable, cycles, disconnected |
| Dijkstra | Weighted city routes | nonnegative weights, ties, unreachable |
| Bellman-Ford | Transport credit routes | negative edges, reachable negative cycle |
| Topological sort | Factory dependencies | cycle, isolated nodes |
| DSU/MST | Connect neighborhoods | disconnected graph, repeated unions |
| Greedy | Delivery interval planning | ties, overlapping intervals |
| DP | Resource allocation | zero capacity, impossible state |
| Trie | Autocomplete terminal | prefix, absent word |
| Fenwick/segment tree | City resource range queries | boundary updates, single element |
| Bit operations | Switchboard | zero, fixed width/sign policy |
| Math | Modular power generator | modulus 1, zero exponent |

Start with BFS maze, Dijkstra routing, heap dispatch, binary search and knapsack. Add remaining topics gradually. Trace events: visit, compare, enqueue, dequeue, relax, update, choose, finish; bounded events and replay slider. Explain that measured runtime is not proof of asymptotic complexity. Provide independent reference solvers and property/oracle tests.

Other districts: DB (SQL joins, indexes, transactions, isolation using a disposable dataset); OS (FCFS/RR scheduling, page replacement, deadlock detection); network (routing, DNS, retransmission and congestion concepts in simulation); AI (linear classifier, gradient descent, embeddings and retrieval on tiny local datasets). Each gets at least one meaningful playable experiment before more modules are added.
