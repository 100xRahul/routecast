export function at<T>(items: ArrayLike<T>, index: number): T {
  const item = items[index]
  if (item === undefined) {
    throw new RangeError(`Index ${index.toString()} is out of range (length ${items.length.toString()})`)
  }
  return item
}
