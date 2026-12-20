-- Keep resident and household details accessible only through the authenticated
-- perangkat map. The public homepage no longer exposes the population map.
revoke execute on function public.get_public_population_map()
  from public, anon, authenticated;
