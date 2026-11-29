-- Emergency presentation-only kill switch. Run as project administrator.
-- No school records, transactions, sessions or authentication settings are changed.
begin;
update grind_private.narrative_campaigns set enabled=false where enabled;
notify pgrst, 'reload schema';
commit;
