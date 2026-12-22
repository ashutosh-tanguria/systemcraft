import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  build, canStand, circuit, collect, createWorld, dispatch, dock, grain,
  move, remove, stepRover, terrain, undo, type Revision,
} from '../packages/sim/world.ts'

test('seeded shore is reproducible and differs across seeds', () => {
  const sampled = (seed: number) => Array.from({ length: 33 * 27 }, (_, index) => terrain(seed, index % 33 - 16, Math.floor(index / 33) - 13))
  assert.deepEqual(sampled(714), sampled(714))
  assert.notDeepEqual(sampled(714), sampled(715))
  assert.ok(grain(714, -1, 0) < 1)
})

test('walk slides against buildings, stops at the coast and cannot tunnel on a long frame', () => {
  const world = createWorld()
  world.avatar = { x: -1, z: -1.5 }
  for (let i = 0; i < 30; i++) move(world, 0, -1, .02, true)
  assert.ok(world.avatar.z > -2)
  world.avatar = { x: 0, z: 7 }
  move(world, 0, 1, 5, true)
  assert.ok(world.avatar.z <= 7.32)
  for (let i = 0; i < 60; i++) move(world, 0, 1, .05, true)
  assert.ok(world.avatar.z < 8.5)
  assert.equal(canStand(world, { x: 0, z: 15 }), false)
})

test('build, remove and undo keep alloy and plot occupancy consistent', () => {
  const world = createWorld()
  const cell = { x: 1, z: 3 }
  const added = build(world, cell, 'wall', 5) as Revision
  assert.equal(added.added?.turn, 1)
  assert.equal(world.stock, 3)
  assert.match(String(build(world, cell, 'deck', 0)), /occupied/)
  assert.equal(canStand(world, cell), false)
  const removed = remove(world, cell) as Revision
  assert.equal(world.stock, 4)
  undo(world, removed)
  undo(world, added)
  assert.deepEqual(world.buildings, [])
  assert.equal(world.stock, 4)
  world.avatar = cell
  assert.match(String(build(world, cell, 'wall', 0)), /clear/)
  assert.match(String(build(world, { x: 8, z: 3 }, 'deck', 0)), /marked/)
})

test('the circuit respects a rotated relay and treats worklights as terminals', () => {
  const world = createWorld(714, 'creative')
  for (const [x, z] of [[1, 3], [2, 3], [2, 2], [4, 2], [5, 2], [5, 3], [6, 3], [7, 3]] as const) {
    build(world, { x, z }, 'deck', 0)
  }
  assert.match(String(build(world, { x: 4, z: 3 }, 'deck', 0)), /damaged/)
  build(world, { x: 3, z: 2 }, 'relay', 1)
  assert.equal(circuit(world).live, false)
  remove(world, { x: 3, z: 2 })
  build(world, { x: 3, z: 2 }, 'relay', 2)
  assert.equal(circuit(world).live, true)
  build(world, { x: 4, z: 1 }, 'lamp', 0)
  build(world, { x: 4, z: 0 }, 'deck', 0)
  assert.equal(circuit(world).powered.has('4,1'), true)
  assert.equal(circuit(world).powered.has('4,0'), false)
})

test('salvage pays once and remote collection fails', () => {
  const world = createWorld()
  assert.equal(collect(world, 1), false)
  assert.equal(collect(world, 0), true)
  assert.equal(collect(world, 0), false)
  assert.equal(world.stock, 10)
})

test('rover runs a repeatable bounded route and reports blocked paths and bad cargo commands', () => {
  const world = createWorld()
  const route = ['north', 'north', 'north', 'collect', 'south', 'south', 'south', 'deliver'] as const
  for (let i = 0; i < 2; i++) {
    const rover = dispatch(route)
    for (let j = 0; j <= route.length; j++) stepRover(world, rover)
    assert.equal(rover.status, 'Route complete.')
    assert.deepEqual(rover.position, dock)
  }
  assert.equal(world.stock, 14)
  const bad = dispatch(['deliver'])
  stepRover(world, bad)
  assert.match(bad.status, /cargo/)
  const blocked = dispatch(['west', 'west', 'west', 'west', 'north', 'north', 'north', 'north'])
  for (let i = 0; i <= blocked.program.length; i++) stepRover(world, blocked)
  assert.match(blocked.status, /blocked/)
  assert.equal(dispatch(Array.from({ length: 30 }, () => 'north')).program.length, 16)
})
