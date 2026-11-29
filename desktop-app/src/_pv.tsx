// APERÇU local (non versionné) : monte les pages iRemoTech / Genjutsu avec de fausses données pour les captures.
import '@fontsource-variable/inter'
import { createRoot } from 'react-dom/client'
import { BlowAutoPilot, type IrtTab } from './pages/BlowAutoPilot'
const user = { id: 'u1', email: 'demo@example.com' } as never
const org = { currentOrg: { id: 'o1', name: 'Agence', owner_id: 'u1' }, myOrgs: [], role: 'owner', perms: {}, loading: false, switchOrg: () => {}, reload: async () => {} } as never
function App() {
  const tab = (new URLSearchParams(location.search).get('tab') ?? 'posting') as IrtTab
  return <div style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 28px 80px' }}><BlowAutoPilot user={user} org={org} tab={tab} onTab={t => { location.search = `?tab=${t}` }} /></div>
}
createRoot(document.getElementById('root')!).render(<App />)
