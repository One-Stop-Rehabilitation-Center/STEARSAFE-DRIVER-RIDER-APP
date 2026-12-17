// Age rules (old build's identity registration): under 13 can't have an account; 13–17 ride only through a
// parent's family group (every ride waits for the parent's OK); ID and face checks are for adults only.
// STEARSafe stores only the age group, never a birth date.
export type AgeGroup = 'adult' | 'teen';
export function cleanAgeGroup(v: unknown): AgeGroup | 'under13' | null {
  return v === 'adult' || v === 'teen' || v === 'under13' ? v : null;
}
export const TEEN_RULES = {
  noAccountUnder: 13,
  teenMessage: 'Riders 13–17 ride through a parent’s family group. Ask your parent to add you in Groups; every ride you book will wait for their OK.',
  under13Message: 'Children under 13 can’t have a STEARSafe account. A parent can book a ride for them (with a car seat or booster if needed).',
};
/** Things a teen account may not do. */
export function teenBlocked(action: 'drive' | 'carshare' | 'own_booking'): string {
  return action === 'drive' ? 'You must be an adult to drive for STEARSafe.'
    : action === 'carshare' ? 'You must be an adult to rent or list a car.'
    : TEEN_RULES.teenMessage;
}
