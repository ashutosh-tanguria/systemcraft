// Shared path reconstruction for the guided example and the weighted-path tests.
export const restoreRoute = `
path:
let node = goal
let count = 0
back:
set 256 + count = node
let count = count + 1
if node == start goto send
let node = mem(32 + node)
goto back
send:
let count = count - 1
push mem(256 + count)
if count > 0 goto send
return mem(goal) - 1
lost:
return -1`

export const guidedBfs = `# Scratch regions: distance+1 [0..31], parents [32..63], queue [64..]
let w = input(0)
let h = input(1)
let start = input(2)
let goal = input(3)
let head = 0
let tail = 1
set start = 1
set 64 = start
trace enqueue start
dequeue:
if head == tail goto lost
let at = mem(64 + head)
let head = head + 1
trace visit at
if at == goal goto path
let d = 0
neighbors:
if d == 4 goto dequeue
let d = d + 1
if d == 1 goto north
if d == 2 goto south
if d == 3 goto west
if at % w == w - 1 goto neighbors
let to = at + 1
goto check
north:
let to = at - w
goto check
south:
let to = at + w
goto check
west:
if at % w == 0 goto neighbors
let to = at - 1
check:
if to < 0 or to >= w*h goto neighbors
if input(4 + to) == 0 or mem(to) > 0 goto neighbors
set to = mem(at) + 1
set 32 + to = at
set 64 + tail = to
let tail = tail + 1
trace enqueue to
goto neighbors
${restoreRoute}`
