/**
 * Patch onboarding cache after other-cert create/update/delete.
 * Avoids refetching /onboarding/resume on every save.
 */
export function applyOtherCertificationToOnboardingCache(queryClient, saved, mode = 'upsert') {
  if (!saved) return;

  queryClient.setQueryData(['onboarding'], (old) => {
    if (!old?.data?.profile) return old;

    const list = Array.isArray(old.data.profile.otherCertifications)
      ? old.data.profile.otherCertifications
      : [];
    const savedId = String(saved._id || saved.id || '');

    let nextList = list;
    if (mode === 'remove') {
      nextList = list.filter((item) => String(item?._id || item?.id) !== savedId);
    } else if (mode === 'create') {
      const exists = list.some((item) => String(item?._id || item?.id) === savedId);
      nextList = exists
        ? list.map((item) => (String(item?._id || item?.id) === savedId ? { ...item, ...saved } : item))
        : [...list, saved];
    } else {
      nextList = list.map((item) => (
        String(item?._id || item?.id) === savedId ? { ...item, ...saved } : item
      ));
      if (!nextList.some((item) => String(item?._id || item?.id) === savedId)) {
        nextList = [...nextList, saved];
      }
    }

    return {
      ...old,
      data: {
        ...old.data,
        profile: {
          ...old.data.profile,
          otherCertifications: nextList,
        },
      },
    };
  });
}
