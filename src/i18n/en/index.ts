import core from './core.json'
import part_links from './part_links.json'
import part_videos from './part_videos.json'
import part_stories from './part_stories.json'
import part_backup from './part_backup.json'
import part_discord from './part_discord.json'
import part_clips from './part_clips.json'
import part_sync from './part_sync.json'
import part_diff from './part_diff.json'
import part_adaptation from './part_adaptation.json'

export default {
  ...core,
  ...part_links,
  ...part_videos,
  ...part_stories,
  ...part_backup,
  ...part_discord,
  ...part_clips,
  ...part_sync,
  ...part_diff,
  ...part_adaptation,
}
