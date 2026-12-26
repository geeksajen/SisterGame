import { describe, expect, it } from 'vitest'
import { BOARDS } from './carve'
import { NOVICE, race, REGULAR, type Style } from './gate-bot'
import { EVENTS, layTrack } from './gates'
import { loadResort } from './resorts/local'

/** 假人只能按左右、上、下，和真人一樣。滑得完、過得了門，才代表旗門擺得合理、操控也夠用。 */
describe.each(EVENTS)('假人滑$name', (event) => {
  const track = layTrack(loadResort(event.resort), event)
  function finish(board: (typeof BOARDS)[number]['id'], style: Style) {
    let air = 0
    const { ride, events } = race(track, board, style, { watch: (r) => { if (r.airborne) air++ } })
    expect(ride.finished).toBe(true)
    expect(events.filter((e) => e.type === 'crash' || e.type === 'return')).toEqual([])
    // 沒按跳躍就不該一直飛起來，不然雪板沒辦法一直咬著雪
    expect(air / 60).toBeLessThan(1)
    return ride
  }

  it.each(BOARDS)('$name：新手滑得完，只會按到底再放也過得了門；熟練以後明顯更快', ({ id }) => {
    const novice = finish(id, NOVICE), regular = finish(id, REGULAR)
    expect(novice.missed).toBeLessThanOrEqual(1)
    expect(regular.missed).toBeLessThanOrEqual(1)
    expect(regular.finishTime!).toBeLessThan(novice.finishTime! - 4)
  })

  it('同樣的按法，每次滑出來都一樣', () => {
    expect(race(track, 'gs', NOVICE).ride.splits).toEqual(race(track, 'gs', NOVICE).ride.splits)
  })
})
