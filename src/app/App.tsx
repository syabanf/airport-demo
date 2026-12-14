import { RouterProvider } from 'react-router/dom'
import { DemoContext } from '@/presentation/hooks/demo'
import { ToastProvider } from '@/presentation/ui/Toast'
import { store } from './container'
import { router } from './router'

export function App() {
  return (
    <DemoContext.Provider value={store}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </DemoContext.Provider>
  )
}
