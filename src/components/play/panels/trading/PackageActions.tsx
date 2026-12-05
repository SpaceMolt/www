'use client'

import { useState } from 'react'
import { PackageOpen, PackagePlus, PackageSearch } from 'lucide-react'
import type { BulkCraftResponse, InspectPackageData, PackageJobResponse } from '@spacemolt/lib'
import { useAccountStore, useCommandMutation, usePendingAction } from '@/lib/spacemolt'
import { usePlay } from '../../PlayProvider'
import { ConfirmAction, shared, useAction } from '../../shared'
import type { ItemQty, Selection } from '../../shared/itemSelection'
import styles from './StorageView.module.css'

const isPackage = (item: ItemQty) => item.item_id.startsWith('package:')

/**
 * Pack, unpack and look inside sealed packages (the pack_package / unpack_package craft recipes).
 * `source` is the store the picked rows sit in (storage, cargo, faction or faction:<bucket>); results land in the same store.
 */
export function PackageActions({ picked, source, onDone }: { picked: ItemQty[]; source: string; onDone: (selection: Selection) => void }) {
  const store = useAccountStore()
  const mutate = useCommandMutation()
  const { uiStore } = usePlay()
  const { run } = useAction()
  const pending = usePendingAction() !== null
  const [mode, setMode] = useState<'pack' | 'unpack' | null>(null)
  const [label, setLabel] = useState('')
  const [contents, setContents] = useState<InspectPackageData[] | null>(null)
  const packages = picked.filter(isPackage)
  const loose = picked.filter((i) => !isPackage(i))
  // The selection can change under an open confirm or contents list; drop what no longer fits it.
  const canPack = loose.length > 0 && packages.length === 0
  const shown = mode === 'pack' && canPack ? 'pack' : mode === 'unpack' && packages.length > 0 ? 'unpack' : null
  const shownContents = contents?.filter((p) => packages.some((i) => i.item_id === `package:${p.package_id}`))

  const finish = () => {
    setMode(null)
    setLabel('')
    setContents(null)
    uiStore.dispatch({ type: 'storage_changed' })
    onDone({})
  }

  const pack = async () => {
    const r = await run(
      'pack',
      () => mutate((c) => c.spacemolt.craft({ id: 'pack_package', items: loose, label: label.trim(), source }), { label: 'pack_package' }),
      (r) => (r.delta.details as PackageJobResponse | undefined)?.message,
    )
    if (r) finish()
  }

  // One bulk craft queues every unpack in a single action.
  const unpack = async () => {
    const r = await run('unpack', () =>
      mutate((c) => c.spacemolt.craft({ jobs: packages.map((p) => ({ recipe_id: 'unpack_package', package_id: p.item_id, source })) }), { label: 'unpack_package' }),
    )
    if (!r) return
    const results = (r.delta.details as BulkCraftResponse | undefined)?.results ?? []
    const failed = results.filter((x) => !x.success)
    uiStore.dispatch(
      failed.length
        ? { type: 'toast', kind: 'danger', text: `Queued ${results.length - failed.length} of ${results.length} unpack jobs: ${failed.map((x) => x.error ?? 'failed').join('; ')}` }
        : { type: 'event', kind: 'success', text: results[0]?.message ?? `Queued ${results.length} unpack jobs` },
    )
    finish()
  }

  const inspect = () =>
    run('inspect', async () => {
      const found = await Promise.all(packages.map(async (p) => (await store.account.commands.spacemolt.inspect({ id: p.item_id })).structuredContent?.package))
      setContents(found.filter((p): p is InspectPackageData => Boolean(p)))
    })

  if (shown === 'pack') {
    return (
      <>
        <input
          className={shared.textInput}
          placeholder="Package label (optional)"
          aria-label="Package label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <ConfirmAction
          variant="accent"
          message={`Pack ${loose.length} item type${loose.length === 1 ? '' : 's'} into one sealed package? Needs a Logistics facility and uses one cargo container. Total size must be 100 or less.`}
          confirmLabel="Pack"
          cancelLabel="Back"
          confirmDisabled={pending}
          onConfirm={pack}
          onCancel={() => setMode(null)}
        />
      </>
    )
  }
  if (shown === 'unpack') {
    return (
      <ConfirmAction
        message={`Unpack ${packages.length} package${packages.length === 1 ? '' : 's'}? Logistics returns the cargo container; the Station Workshop is slower and uses it up. Opening freight you carry under contract breaches it.`}
        confirmLabel="Unpack"
        cancelLabel="Back"
        confirmDisabled={pending}
        onConfirm={unpack}
        onCancel={() => setMode(null)}
      />
    )
  }

  return (
    <>
      {canPack && (
        <button className={shared.subtleBtn} disabled={pending} onClick={() => setMode('pack')} title="Seal the selected items into one package" type="button">
          <PackagePlus size={10} /> Pack
        </button>
      )}
      {packages.length > 0 && (
        <>
          <button className={shared.subtleBtn} onClick={shownContents?.length ? () => setContents(null) : inspect} title="Show what the selected packages hold" type="button">
            <PackageSearch size={10} /> {shownContents?.length ? 'Hide contents' : 'Contents'}
          </button>
          <button className={shared.subtleBtn} disabled={pending} onClick={() => setMode('unpack')} title="Open the selected packages into loose items (other selected items are left alone)" type="button">
            <PackageOpen size={10} /> Unpack
          </button>
        </>
      )}
      {shownContents?.map((p) => (
        <div key={p.package_id} className={styles.packageContents}>
          <span className={styles.shipName}>{p.label || 'Unlabelled package'} (size {p.size})</span>
          <span className={styles.shipStat}>{p.contents.map((i) => `${i.name ?? i.item_id} x${i.quantity}`).join(', ') || 'empty'}</span>
          {p.shipment && (
            <span className={styles.shipStat}>
              Freight ({p.shipment.role.replace('_', ' ')}, {p.shipment.status.replace('_', ' ')}) to {p.shipment.destination_name ?? p.shipment.destination_base_id}: do not open it.
            </span>
          )}
        </div>
      ))}
    </>
  )
}
