import { Link } from 'react-router'
import { buttonStyles } from '../ui/buttonStyles'
import { EmptyState } from '../ui/States'

export default function NotFound() {
  return (
    <div className="mx-auto mt-10 max-w-md">
      <EmptyState title="This page does not exist" action={<Link to="/overview" className={buttonStyles({ variant: 'solid', size: 'sm' })}>Go to the overview</Link>}>
        The link may be old. Every screen in the demo is in the sidebar.
      </EmptyState>
    </div>
  )
}
