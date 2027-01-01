import { TALL, WIDE, type CourseLine } from './course-line'

/** 賽道的小地圖。 */
export const CourseMap = ({ line: { line, red, blue } }: { line: CourseLine }) => (
  <svg className="course-map" aria-hidden="true" viewBox={`0 0 ${WIDE} ${TALL}`}><path className="way" d={line} /><path className="red" d={red} /><path className="blue" d={blue} /></svg>
)
