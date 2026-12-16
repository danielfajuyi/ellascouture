import { Link } from 'react-router-dom'
import InstallCard from '../../components/InstallCard'
import PushToggle from '../../components/PushToggle'
import { Btn, Card, Page } from '../../components/ui/kit'
import { useAuth } from '../../context/AuthContext'

const ROLE = { owner: 'Owner', frontdesk: 'Front desk', tailor: 'Tailor' }
// Each person's own settings: notifications on this phone or computer, and the studio app on the home screen.
export default function Account() {
  const { profile, staff, can, signOut } = useAuth()
  return (
    <Page kicker={ROLE[staff] || 'Staff'} title={profile?.full_name || 'My account'} sub="Settings for you, on this device.">
      <div className="vs" style={{ '--g': '16px', maxWidth: 640 }}>
        <Card title="Notifications" big><PushToggle audience="staff" /></Card>
        <InstallCard />
        {can('backup') && <Card title="Backups & data" big><p className="mute" style={{ fontSize: 14, marginBottom: 12 }}>Make a backup, download one, or export a single customer’s data.</p><Btn as={Link} to="/admin/settings?tab=backups" variant="pri" icon="download">Open backups</Btn></Card>}
        <Btn variant="ghost" onClick={signOut}>Sign out</Btn>
      </div>
    </Page>
  )
}
