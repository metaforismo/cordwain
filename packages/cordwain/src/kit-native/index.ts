/**
 * Cordwain's components on a phone. `import { Button } from "cordwain"` gives this kit where the conditions
 * `react-native` or `welt-native` hold, with the names and props of the web kit.
 */
// The styles of the app are compiled away, but the import of `style` stays and has to be there.
export * from "../style";
export { setTheme, Theme, useTheme, registerThemes } from "../native";

export { Box, type BoxProps } from "./box";
export { Text, type TextPreset, type TextProps, type Tone } from "./text";
export { Heading, type HeadingProps } from "./heading";
export { Grid, Row, ScrollArea, Spacer, Stack, type GridProps, type ScrollAreaProps, type SpacerProps, type StackProps } from "./layout";
export { Separator, type SeparatorProps } from "./separator";
export { Pressable, type PressableProps, type PressState } from "./pressable";
export * from "./icons";
export { Portal, PortalHost, carryThroughPortals, type PortalHostProps, type PortalProps } from "./portal";
export { SafeArea, useSafeInsets, type Edge, type SafeAreaProps } from "./safe-area";
export { VisuallyHidden } from "./visually-hidden";
export type { ClickEvent } from "./kit";
export { Button, type ButtonProps } from "./button";
export { IconButton, type IconButtonProps } from "./icon-button";
export { ButtonGroup, type ButtonGroupProps } from "./button-group";
export { Toggle, type ToggleProps } from "./toggle";
export { ToggleGroup, type ToggleItem, type ToggleGroupProps } from "./toggle-group";
export { Segmented, type Choice, type SegmentedProps } from "./segmented";
export { Link, Anchor, LinkProvider, type LinkProps, type AnchorProps } from "./link";
export { Toolbar, type ToolbarProps } from "./toolbar";
export { Switch, type CheckProps } from "./switch";
export { Checkbox, type CheckboxProps } from "./checkbox";
export { RadioGroup, type RadioGroupProps, type RadioOption } from "./radio-group";
export { Slider, type SliderProps } from "./slider";
export { RangeSlider, type RangeSliderProps, type Pair } from "./range-slider";
export { Input, type InputProps } from "./input";
export { InputGroup, type InputGroupProps } from "./input-group";
export { Label, type LabelProps } from "./label";
export { Area, type AreaProps } from "./area";
export { Field, useField, type FieldProps, type FieldBase } from "./field";
export { TextField, type TextFieldProps } from "./text-field";
export { TextArea, type TextAreaProps } from "./text-area";
export { PasswordField, type PasswordFieldProps } from "./password-field";
export { SearchField, type SearchFieldProps } from "./search-field";
export { InputOTP, type InputOTPProps } from "./input-otp";
export { NumberField, type NumberFieldProps } from "./number-field";
export { KeyboardArea, type KeyboardAreaProps } from "./keyboard-area";
export { Form, useForm, type FormProps } from "./form";
export { errorsOf, type Schema, type Errors, type FormOptions } from "../logic/form";
export { Progress, type ProgressProps } from "./progress";
export { Meter, type MeterProps } from "./meter";
export { Spinner, type SpinnerProps } from "./spinner";
export { Skeleton, type SkeletonProps } from "./skeleton";
export { Badge, type BadgeProps } from "./badge";
export { Avatar, initials, type AvatarProps } from "./avatar";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export { StatusDot, type Status, type StatusDotProps } from "./status-dot";
export { Card, type CardProps } from "./card";
export { Kbd, type KbdProps } from "./kbd";
export { Sheet, type SheetProps, Dialog, type DialogProps, AlertDialog, type AlertDialogProps, ActionSheet, type ActionSheetProps } from "./dialog";
export * from "./absent";
export { Menu, ContextMenu, Tooltip, HoverCard, Popover, type MenuProps, type ContextMenuProps, type TooltipProps, type HoverCardProps, type PopoverProps } from "./menu";
export type { MenuItem, MenuAction } from "../logic/menu";
export { Select, Combobox, type SelectProps, type ComboboxProps } from "./select";
export type { Option, SelectOptions } from "../logic/select";
export { CommandPalette, type CommandPaletteProps, type Command } from "./palette";
export { Toaster, toast, closeToast, type ToasterProps, type ToastOptions, type Toast } from "./toaster";
