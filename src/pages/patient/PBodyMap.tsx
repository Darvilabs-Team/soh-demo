import { useNavigate, useSearchParams } from 'react-router-dom'
import { Watch } from '../../components/icons'
import { Button, PageHeader } from '../../components/ui'
import { usePortalMember } from '../../components/PatientShell'
import { BodyTwinWorkspace } from '../../components/BodyTwinWorkspace'
import { ORGAN_LIST, useTwinStore, type BodySex, type OrganId } from '../../lib/mock/bodyTwin'

const FEMALE_IDS = new Set(['m-kamala', 'm-aarohi'])

export default function PBodyMap() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { member } = usePortalMember()
  const store = useTwinStore(member.id)
  const sex: BodySex = FEMALE_IDS.has(member.id) ? 'F' : 'M'
  const connectedCount = store.devices.filter((d) => d.connected).length

  const organParam = params.get('organ') as OrganId | null
  const initialOrgan = organParam && ORGAN_LIST.includes(organParam) ? organParam : null

  return (
    <div>
      <PageHeader
        eyebrow="3D Body Digital Twin"
        title={member.relation === 'Self' ? 'Body health map' : `${member.name.split(' ')[0]}'s body health map`}
        subtitle="Correlates wearable vitals, laboratory panels, and logged daily symptoms across 8 anatomical systems."
        actions={
          <Button variant="secondary" icon={<Watch className="size-4 text-brand" />} onClick={() => nav('/portal/devices')}>
            Devices ({connectedCount} active)
          </Button>
        }
      />
      <BodyTwinWorkspace
        mode="patient"
        initialSex={sex}
        initialOrgan={initialOrgan}
        patientName={member.name}
        patientId={member.id}
      />
    </div>
  )
}
