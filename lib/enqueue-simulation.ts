let simulationQueue: Promise<void> = Promise.resolve()

export const enqueueSimulation = <T>(task: () => Promise<T>): Promise<T> => {
  const run = simulationQueue.then(task, task)
  simulationQueue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}
