/** Composition root: the one place that picks adapters. The demo keeps its snapshot in this browser. */
import { createDemoStore } from '@/application/store'
import { localSnapshot } from '@/infrastructure/localSnapshot'

export const store = createDemoStore(localSnapshot)
