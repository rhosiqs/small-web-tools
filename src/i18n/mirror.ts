/** The shape a translation must have: the same keys as the English source, every leaf a string. */
export type Mirror<T> = { [K in keyof T]: T[K] extends string ? string : Mirror<T[K]> };
