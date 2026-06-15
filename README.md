# jira-confluence-tab-grouper
Chrome extension that groups Jira tabs by project key and Confluence tabs by space - with one-click group closing.

# Installation

1. Download/Unzip the files in a folder.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the `jira-confluence-tab-grouper` folder.

# What It Does

## Jira Grouping

The extension detects Jira tabs based on URL patterns and groups them by project key:

- `/browse/PROJ-123` → **Jira · PROJ**
- `/jira/software/projects/PROJ/` → **Jira · PROJ**
- `/jira/core/projects/PROJ/` → **Jira · PROJ**
- General Jira dashboard tabs → **Jira · Dashboard**

## Confluence Grouping

The extension detects Confluence tabs and groups them by space key:

- `/wiki/spaces/SPACEKEY/` → **Confluence · SPACEKEY**
- `/display/SPACEKEY/` (classic Confluence) → **Confluence · SPACEKEY**

# Popup UI

- **Group All Tabs** button — scans the current browser window and groups all supported tabs.
- Groups are separated into **Jira** and **Confluence** sections.
- Each group is color-coded using Chrome’s native tab group colors.
- Click a group header to **collapse** or **expand** the tab list.
- Click **✕** on a group to close all tabs within that group.
- Click any tab in the list to immediately switch to that tab.
