/**
 * Patch onboarding cache after a work-history section PATCH.
 * Avoids refetching /onboarding/resume on every save.
 */
export function applyWorkHistorySectionToOnboardingCache(queryClient, section, payload = {}) {
  const sectionValue = payload?.[section];
  const nextCompletion = payload?.profileCompletion;

  queryClient.setQueryData(['onboarding'], (old) => {
    if (!old?.data?.profile) return old;

    const profilePatch = {
      ...old.data.profile,
      ...(sectionValue !== undefined ? { [section]: sectionValue } : {}),
      ...(nextCompletion ? { profileCompleteness: nextCompletion } : {}),
    };

    return {
      ...old,
      data: {
        ...old.data,
        profile: profilePatch,
        ...(nextCompletion ? { profileCompletion: nextCompletion } : {}),
      },
    };
  });
}
