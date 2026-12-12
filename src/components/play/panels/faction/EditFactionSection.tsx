'use client'

import { useState } from 'react'
import { Save } from 'lucide-react'
import type { Commands, FactionInfoResponse } from '@spacemolt/lib'
import { useAccountStore, useLocationState } from '@/lib/spacemolt'
import { ActionButton } from '../../ActionButton'
import styles from '../FactionPanel.module.css'
import { useAction } from '../../shared'
import { useFactionService } from './useFactionService'

type EditParams = Parameters<Commands['spacemolt_faction_admin']['edit']>[0]

/** Faction description, charter and colors. The parent shows it only with manage_roles; saving also needs a Faction Desk here. */
export function EditFactionSection({ info, onChanged }: { info: FactionInfoResponse; onChanged: () => void }) {
  const store = useAccountStore()
  const { busy, run } = useAction()
  const docked = Boolean(useLocationState()?.docked_at)
  const hasDesk = useFactionService('faction_admin')
  const [description, setDescription] = useState(info.description ?? '')
  const [charter, setCharter] = useState(info.charter ?? '')
  const [primary, setPrimary] = useState(info.primary_color || '#00d4ff')
  const [secondary, setSecondary] = useState(info.secondary_color || '#ff6b35')

  const save = async () => {
    const params: EditParams = {
      description, charter,
      // Send colors only when edited, so a description save keeps an unset color unset.
      ...(primary !== (info.primary_color || '#00d4ff') && { primary_color: primary }),
      ...(secondary !== (info.secondary_color || '#ff6b35') && { secondary_color: secondary }),
    }
    if (await run('edit', () => store.account.commands.spacemolt_faction_admin.edit(params), 'Faction updated', 'toast')) onChanged()
  }

  if (!docked || hasDesk === false) return <div className={styles.label}>Editing needs a Faction Desk at the station you are docked at. Build one from Facilities.</div>

  return (
    <div className={styles.form}>
      <div className={styles.field}>
        <label className={styles.label}>Description</label>
        <textarea className={styles.textarea} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className={styles.field}>
        <label className={styles.label}>Charter</label>
        <textarea className={styles.textarea} rows={3} value={charter} onChange={(e) => setCharter(e.target.value)} />
      </div>
      <div className={styles.diplomacyRow}>
        <label className={styles.checkLabel}>
          <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} /> Primary
        </label>
        <label className={styles.checkLabel}>
          <input type="color" value={secondary} onChange={(e) => setSecondary(e.target.value)} /> Secondary
        </label>
      </div>
      <div className={styles.formActions}>
        <ActionButton label="Save Faction" icon={<Save size={12} />} onClick={save} loading={busy === 'edit'} size="sm" />
      </div>
    </div>
  )
}
