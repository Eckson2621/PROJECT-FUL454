-- Merge overlapping platform-admin and owner/participant policies without changing effective access.
-- Admin access is retained explicitly; SELECT policies already include admins where required.

-- Agent access requests
drop policy if exists agent_requests_admin_all on public.agent_access_requests;
drop policy if exists agent_requests_agent_insert on public.agent_access_requests;
drop policy if exists agent_requests_participant_status_update on public.agent_access_requests;
create policy agent_requests_insert_agent_or_admin
on public.agent_access_requests for insert to authenticated
with check (
  (
    agent_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.account_type = 'agent'
        and p.approval_status = 'approved'
    )
    and exists (
      select 1 from public.property_listings l
      where l.id = agent_access_requests.listing_id
        and l.owner_id = agent_access_requests.owner_id
        and l.status = 'approved'
    )
  )
  or (select public.is_platform_admin())
);
create policy agent_requests_update_participants_or_admin
on public.agent_access_requests for update to authenticated
using (
  agent_id = (select auth.uid())
  or owner_id = (select auth.uid())
  or (select public.is_platform_admin())
)
with check (
  (
    (owner_id = (select auth.uid()) and status = any(array['owner_approved','owner_rejected']))
    or (agent_id = (select auth.uid()) and status = 'revoked')
  )
  or (select public.is_platform_admin())
);
create policy agent_requests_admin_delete
on public.agent_access_requests for delete to authenticated
using ((select public.is_platform_admin()));

-- Listing contacts
drop policy if exists contacts_admin_all on public.listing_contacts;
drop policy if exists contacts_owner_delete on public.listing_contacts;
drop policy if exists contacts_owner_insert on public.listing_contacts;
drop policy if exists contacts_owner_update on public.listing_contacts;
create policy contacts_owner_or_admin_delete
on public.listing_contacts for delete to authenticated
using (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_contacts.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
);
create policy contacts_owner_or_admin_insert
on public.listing_contacts for insert to authenticated
with check (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_contacts.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
);
create policy contacts_owner_or_admin_update
on public.listing_contacts for update to authenticated
using (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_contacts.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
)
with check (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_contacts.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
);

-- Listing photos
drop policy if exists photos_admin_all on public.listing_photos;
drop policy if exists photos_owner_delete on public.listing_photos;
drop policy if exists photos_owner_insert on public.listing_photos;
create policy photos_owner_or_admin_delete
on public.listing_photos for delete to authenticated
using (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_photos.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
);
create policy photos_owner_or_admin_insert
on public.listing_photos for insert to authenticated
with check (
  exists (
    select 1 from public.property_listings l
    where l.id = listing_photos.listing_id
      and l.owner_id = (select auth.uid())
  )
  or (select public.is_platform_admin())
);
create policy photos_admin_update
on public.listing_photos for update to authenticated
using ((select public.is_platform_admin()))
with check ((select public.is_platform_admin()));

-- Profiles
drop policy if exists profiles_admin_update on public.profiles;
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self_or_admin
on public.profiles for update to authenticated
using (id = (select auth.uid()) or (select public.is_platform_admin()))
with check (id = (select auth.uid()) or (select public.is_platform_admin()));

-- Property listings
drop policy if exists listings_admin_all on public.property_listings;
drop policy if exists listings_owner_delete on public.property_listings;
drop policy if exists listings_owner_insert on public.property_listings;
drop policy if exists listings_owner_update_unapproved on public.property_listings;
create policy listings_owner_or_admin_delete
on public.property_listings for delete to authenticated
using (
  (owner_id = (select auth.uid()) and status = any(array['draft','rejected','archived']))
  or (select public.is_platform_admin())
);
create policy listings_owner_or_admin_insert
on public.property_listings for insert to authenticated
with check (
  (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.account_type = 'owner'
        and p.approval_status = 'approved'
    )
    and status = any(array['draft','pending'])
    and reviewed_by is null
    and reviewed_at is null
    and published_at is null
  )
  or (select public.is_platform_admin())
);
create policy listings_owner_or_admin_update
on public.property_listings for update to authenticated
using (owner_id = (select auth.uid()) or (select public.is_platform_admin()))
with check (
  (
    owner_id = (select auth.uid())
    and status = any(array['draft','pending','rejected','archived'])
    and reviewed_by is null
    and reviewed_at is null
    and published_at is null
  )
  or (select public.is_platform_admin())
);
