import {
  Avatar, Button, Checkbox, CommandPalette, ContextMenu, Dialog, EmptyState, Field, IconButton, Kbd, List, Menu, NumberField, Popover, Segmented, Select, Sheet, Slider, Splitter,
  StatusDot, Switch, Tabs, Theme, Toaster, Tooltip, Tree, VirtualList,
} from "cordwain";
import { run } from "./shared";
const kit = [
  Avatar, Button, Checkbox, CommandPalette, ContextMenu, Dialog, EmptyState, Field, IconButton, Kbd, List, Menu, NumberField, Popover, Segmented, Select, Sheet, Slider, Splitter,
  StatusDot, Switch, Tabs, Theme, Toaster, Tooltip, Tree, VirtualList,
];
Object.assign(window, { kit });
run({ all: () => kit.length });
