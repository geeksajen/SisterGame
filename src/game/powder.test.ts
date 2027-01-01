import { expect, it } from 'vitest'
import { checkPowder } from './powder-check'
import { RESORTS } from './resorts'
import { loadResort } from './resorts/local'

checkPowder('rusutsu', () => true)

it('有鬆雪滑道的雪場都檢查了', () => {
  expect(RESORTS.filter(({ id }) => loadResort(id).powder.length).map(({ id }) => id)).toEqual(['naeba', 'rusutsu', 'kiroro'])
})
