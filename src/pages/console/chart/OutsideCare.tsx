import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock } from '../../../components/icons'
import { Button, Card } from '../../../components/ui'
import { api } from '../../../lib/api'
import { PATIENTS } from '../../../lib/data'
import { ROLE_USER } from '../../../lib/hooks'

/**
 * Shown to a doctor who opens a record outside their care (a typed URL or an
 * old link). Nothing from the record is loaded, and the attempt is audited.
 */
export function OutsideCare({ patientId, back = 'My patients', backTo = '/app/patients' }: { patientId: string; back?: string; backTo?: string }) {
  const nav = useNavigate()
  useEffect(() => {
    const u = ROLE_USER.provider
    api.outsideCareDenied(u.name, u.title, `Patient record · ${PATIENTS.find((p) => p.id === patientId)?.mrn ?? patientId}`)
  }, [patientId])
  return (
    <div>
      <button onClick={() => nav(backTo)} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink mb-4 cursor-pointer"><ArrowLeft className="size-4" /> {back}</button>
      <Card className="p-8 md:p-10 text-center max-w-2xl mx-auto mt-2 animate-fade-up">
        <span className="mx-auto size-12 rounded-2xl bg-stone-100 text-ink/70 grid place-items-center"><Lock className="size-6" /></span>
        <h2 className="mt-4 font-semibold text-[18px]">This patient isn’t under your care</h2>
        <p className="mt-2 text-[13.5px] text-muted max-w-md mx-auto leading-relaxed">Doctors can open the records of their own patients only — those registered to them, or booked, messaged or referred by them. If this patient needs you, the front desk can book them into your clinic.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => nav(-1)}>Go back</Button>
          <Button onClick={() => nav('/app/patients')}>My patients</Button>
        </div>
        <p className="mt-5 text-[12px] text-muted">This attempt has been recorded in the audit trail.</p>
      </Card>
    </div>
  )
}
