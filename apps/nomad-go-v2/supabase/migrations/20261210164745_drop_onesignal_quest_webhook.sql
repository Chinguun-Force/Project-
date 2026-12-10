-- Old OneSignal path: quests INSERT -> Edge Function push-notification -> OneSignal.
-- The app sends its own web push for new quests (notifyQuestCreated), so this is redundant.
drop trigger if exists notify_on_new_quest on public.quests;
