import { ClinicsExperience, useClinicCategory } from '@/components/worlds/clinics/ClinicsWorld'
import { builtinCategory } from '@/lib/categories'
import { PlaceType } from '@hawaleak/types'

/**
 * The doctors entry of the clinics world ("عايز تكشف؟"): the same page as
 * `/category/clinic`, opened on the doctors tab. The specialty tiles and the
 * list live at /doctors/list.
 */
export default function DoctorsHomeScreen() {
  const category = useClinicCategory() ?? builtinCategory(PlaceType.CLINIC)
  return <ClinicsExperience category={category} initialTab="doctors" />
}
