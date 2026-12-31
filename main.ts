import { t, interfaceLanguage, calendarLocale, calendarWeekday, calendarMonth } from "./i18n";
import {
    AbstractInputSuggest,
    FileView,
    HoverPopover,
    ItemView,
    MarkdownRenderer,
    Menu,
    Modal,
    Notice,
    Plugin,
    PluginSettingTab,
    type SettingDefinitionItem,
    SuggestModal,
    TAbstractFile,
    TFile,
    TFolder,
    ViewStateResult,
    WorkspaceLeaf,
    requestUrl,
    setIcon
} from "obsidian";
import { match as matchPinyin } from "pinyin-pro";
import { Calendar } from "@fullcalendar/core";
import zhCnLocale from "@fullcalendar/core/locales/zh-cn";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import { DEFAULT_DAILY_NOTE, cleanDailyNoteConfig, renderDailyNoteEditor, preserveSettingsScroll, CreateDailyNoteModal, type DailyNoteConfig } from "./daily-note";
import { MainlandHolidayCalendar, cleanHolidayCache, fetchHolidayYear, type HolidayCache } from "./holidays";
import { CalendarFileIndex } from "./calendar-index";
import { CalendarVirtualList } from "./calendar-virtual-list";

const VIEW_TYPE = "folder-column-navigator";
const CALENDAR_VIEW_TYPE = "folder-column-navigator-calendar";
const ROOT_PATH = "/";
const MIN_NAVIGATION_WIDTH = 145;
const MAX_NAVIGATION_WIDTH = 420;
const DEFAULT_NAVIGATION_WIDTH = 220;
const MIN_CONFIGURABLE_COLUMN_WIDTH = 80;
const MAX_CONFIGURABLE_COLUMN_WIDTH = 800;
const DEFAULT_COLUMN_MIN_WIDTH = 120;
const DEFAULT_COLUMN_MAX_WIDTH = 400;
const MIN_ITEM_FONT_SIZE = 10;
const MAX_ITEM_FONT_SIZE = 24;
const DEFAULT_ROOT_FOLDER_FONT_SIZE = 13;
const DEFAULT_FILE_NAME_FONT_SIZE = 14;
const MIN_ITEM_NAME_WRAP_LINES = 1;
const MAX_ITEM_NAME_WRAP_LINES = 6;
const DEFAULT_ITEM_NAME_WRAP_LINES = 2;
const DRAG_EXPAND_DELAY_MS = 500;
const ARCHIVE_GROUP_KEY = "__fcn_archive__";
const MIN_HOVER_PREVIEW_DELAY_MS = 350;
const MAX_HOVER_PREVIEW_DELAY_MS = 2000;
const DEFAULT_HOVER_PREVIEW_DELAY_MS = 500;
const DEFAULT_HOVER_PREVIEW_ENABLED = true;
const DEFAULT_HOVER_PREVIEW_FOLDER_NOTES = true;
const HOVER_PREVIEW_CLOSE_DELAY_MS = 900;
const MIN_OVERLAY_OPACITY = 40;
const MAX_OVERLAY_OPACITY = 100;
const DEFAULT_OVERLAY_OPACITY = 70;
const MIN_VERTICAL_TREE_COLUMNS = 2;
const MAX_VERTICAL_TREE_COLUMNS = 8;
const DEFAULT_VERTICAL_TREE_COLUMNS = 4;

type SortField = "name" | "modified" | "created" | "custom";
type SortDirection = "asc" | "desc";
type PropertyValueType = "text" | "list" | "number" | "checkbox" | "date" | "datetime";
type FolderIconStyle = "folder" | "chevron" | "none";
type FileIconStyle = "file" | "type" | "none";
type CalendarDisplayMode = "month" | "week" | "year";
type FileDateDisplay = "none" | "created" | "modified";
type ThemeStyle = "simple" | "colorful" | "journal";
type ColorfulPalette = "rainbow" | "ocean" | "forest" | "sunset";

interface FolderColumnNavigatorSettings {
    hiddenRootPaths: string[];
    customFolders: string[];
    customFolderNames: Record<string, string>;
    rootFolderOrder: string[];
    navigationOrder: string[];
    hiddenPatterns: string[];
    /** Whether mouse hover opens the native-style content preview. */
    enableHoverPreview: boolean;
    /** Whether hovering a folder previews its detected folder note. */
    hoverPreviewFolderNotes: boolean;
    hoverPreviewDelayMs: number;
    /** Background opacity used by the plugin's document-level context menu. */
    contextMenuOpacity: number;
    /** Background opacity used by the plugin's file and folder hover previews. */
    hoverPreviewOpacity: number;
    rootFolderFontSize: number;
    fileNameFontSize: number;
    wrapItemNames: boolean;
    /** Keep row separators optional without changing column/group boundaries. */
    showItemSeparators: boolean;
    wrapItemNameMaxLines: number;
    alignFileTreeNames: boolean;
    showFolderNotes: boolean;
    folderNoteMatchFolderName: boolean;
    folderNoteMatchSpecialName: boolean;
    folderNoteSpecialNames: string[];
    folderNoteMetadataKeys: string[];
    fileMetadataKeys: string[];
    showMetadataNames: boolean;
    usePropertyDisplayNames: boolean;
    itemDisplayProperty: string;
    useRootFolderPropertyNames: boolean;
    useFolderTreePropertyNames: boolean;
    useFilePropertyNames: boolean;
    fileDateDisplay: FileDateDisplay;
    hideFileExtensions: boolean;
    /** Saved built-in visual theme, also applied to document-level menu portals. */
    themeStyle: ThemeStyle;
    /** Coordinated accent set used when the colorful visual theme is active. */
    colorfulPalette: ColorfulPalette;
    /** Keep per-directory accents optional without changing the selected palette. */
    rainbowFolders: boolean;
    navigationWidth: number;
    sortField: SortField;
    sortDirection: SortDirection;
    /** Persisted sibling order for every directory that has been manually reordered. */
    customItemOrders: Record<string, string[]>;
    groupItems: boolean;
    groupProperty: string;
    groupArchiveNames: string[];
    groupSortDirection: SortDirection;
    pinnedGroups: string[];
    showRootFoldersAtTop: boolean;
    rootFolderVisibleRows: number;
    verticalTreeEnabled: boolean;
    openFoldersInCurrentColumn: boolean;
    /** Kept only to migrate the legacy toggle; new alignment takes precedence. */
    scrollToNextColumnOnClick?: boolean;
    columnClickAlignment: ColumnClickAlignment;
    currentColumnStart: number;
    verticalTreeMaxColumns: number;
    verticalTreeCollapseSiblings: boolean;
    showItemMetadata: boolean;
    showExtensionMenuItems: boolean;
    folderIconStyle: FolderIconStyle;
    fileIconStyle: FileIconStyle;
    columnMinWidth: number;
    columnMaxWidth: number;
    columnWidths: Record<string, number>;
    showCalendarAtBottom: boolean;
    calendarShowFileIcons: boolean;
    calendarOpenSingleMatch: boolean;
    calendarSearchPaths: string[];
    calendarMatchCreatedDate: boolean;
    calendarMatchModifiedDate: boolean;
    calendarMatchFrontmatter: boolean;
    calendarFrontmatterKeys: string[];
    calendarMatchFilename: boolean;
    calendarFilenamePatterns: string[];
    calendarFileExtensions: string[];
    dailyNote: DailyNoteConfig;
    calendarShowHolidays: boolean;
    holidayOnlineUpdate: boolean;
    holidayCache: HolidayCache;
    /** Vault paths mapped to their intended date, including renamed Canvas/Base notes. */
    calendarCreatedNotes: Record<string, string>;
}

const DEFAULT_SETTINGS: FolderColumnNavigatorSettings = {
    // Portable preferences from the user's current setup. Vault-specific paths,
    // ordering, widths and created-note associations intentionally start empty.
    hiddenRootPaths: [],
    customFolders: [],
    customFolderNames: {},
    rootFolderOrder: [],
    navigationOrder: [],
    hiddenPatterns: [],
    enableHoverPreview: DEFAULT_HOVER_PREVIEW_ENABLED,
    hoverPreviewFolderNotes: DEFAULT_HOVER_PREVIEW_FOLDER_NOTES,
    hoverPreviewDelayMs: DEFAULT_HOVER_PREVIEW_DELAY_MS,
    contextMenuOpacity: DEFAULT_OVERLAY_OPACITY,
    hoverPreviewOpacity: DEFAULT_OVERLAY_OPACITY,
    rootFolderFontSize: DEFAULT_ROOT_FOLDER_FONT_SIZE,
    fileNameFontSize: DEFAULT_FILE_NAME_FONT_SIZE,
    wrapItemNames: true,
    showItemSeparators: false,
    wrapItemNameMaxLines: DEFAULT_ITEM_NAME_WRAP_LINES,
    alignFileTreeNames: true,
    showFolderNotes: true,
    folderNoteMatchFolderName: true,
    folderNoteMatchSpecialName: true,
    folderNoteSpecialNames: ["首页", "Readme", "Home"],
    folderNoteMetadataKeys: [],
    fileMetadataKeys: [],
    showMetadataNames: false,
    usePropertyDisplayNames: false,
    itemDisplayProperty: "aliases",
    useRootFolderPropertyNames: false,
    useFolderTreePropertyNames: false,
    useFilePropertyNames: false,
    fileDateDisplay: "none",
    hideFileExtensions: true,
    themeStyle: "simple",
    colorfulPalette: "rainbow",
    rainbowFolders: true,
    navigationWidth: DEFAULT_NAVIGATION_WIDTH,
    sortField: "name",
    sortDirection: "asc",
    customItemOrders: {},
    groupItems: false,
    groupProperty: "",
    groupArchiveNames: ["archive"],
    groupSortDirection: "asc",
    pinnedGroups: [],
    showRootFoldersAtTop: true,
    rootFolderVisibleRows: 8,
    verticalTreeEnabled: true,
    openFoldersInCurrentColumn: true,
    columnClickAlignment: "current-left",
    currentColumnStart: 3,
    verticalTreeMaxColumns: DEFAULT_VERTICAL_TREE_COLUMNS,
    verticalTreeCollapseSiblings: false,
    showItemMetadata: true,
    showExtensionMenuItems: true,
    folderIconStyle: "chevron",
    fileIconStyle: "none",
    columnMinWidth: DEFAULT_COLUMN_MIN_WIDTH,
    columnMaxWidth: DEFAULT_COLUMN_MAX_WIDTH,
    columnWidths: {},
    showCalendarAtBottom: false,
    calendarShowFileIcons: true,
    calendarOpenSingleMatch: true,
    calendarSearchPaths: [],
    calendarMatchCreatedDate: false,
    calendarMatchModifiedDate: false,
    calendarMatchFrontmatter: true,
    calendarFrontmatterKeys: ["updated", "created", "创建日期", "修改日期", "date"],
    calendarMatchFilename: true,
    calendarFilenamePatterns: ["YYYYMMDD", "YYYY年MM月DD日", "YYYY-MM-DD*"],
    calendarFileExtensions: ["md", "canvas", "base"],
    dailyNote: { ...DEFAULT_DAILY_NOTE },
    calendarShowHolidays: true,
    holidayOnlineUpdate: false,
    holidayCache: {},
    calendarCreatedNotes: {}
};

/** CSS classes shared by the plugin settings UI and optional Style Settings support. */
const THEME_STYLE_CLASSES: Record<ThemeStyle, string> = {
    simple: "fcn-theme-simple",
    colorful: "fcn-theme-colorful",
    journal: "fcn-theme-cartoon"
};

const COLORFUL_PALETTE_LABELS: Record<ColorfulPalette, string> = {
    rainbow: t("彩虹"),
    ocean: t("海盐"),
    forest: t("森野"),
    sunset: t("晚霞")
};

type ColumnClickAlignment = "current-left" | "keep-one" | "keep-two" | "next-left" | "next-right" | "none";
const COLUMN_CLICK_ALIGNMENT_OPTIONS: Record<ColumnClickAlignment, string> = {
    "current-left": t("当前操作列靠左（默认）"),
    "keep-one": t("保留左侧 1 列"),
    "keep-two": t("保留左侧 2 列"),
    "next-left": t("新展开列靠左"),
    "next-right": t("新展开列靠右"),
    none: t("不自动滚动")
};
function cleanColumnClickAlignment(value: unknown, legacyToggle?: boolean): ColumnClickAlignment {
    if (typeof value === "string" && Object.prototype.hasOwnProperty.call(COLUMN_CLICK_ALIGNMENT_OPTIONS, value)) {
        return value as ColumnClickAlignment;
    }
    // Honor an explicit old opt-out. Old opt-in adopts the new current-column default.
    return legacyToggle === false ? "none" : "current-left";
}

interface NavigationEntry {
    path: string;
    name: string;
    kind: "root" | "root-folder" | "custom";
}

interface ItemGroup {
    key: string;
    label: string;
    items: TAbstractFile[];
    isArchive: boolean;
    hasFolderNote: boolean;
}

interface GroupOption {
    key: string;
    label: string;
    isArchive: boolean;
}

type FilterScope =
    | { area: "navigation" }
    | { area: "column"; columnIndex: number };

interface FilterState {
    scope: FilterScope;
    query: string;
}

interface NavigationPosition {
    columnPaths: string[];
    activeColumnIndex: number;
    selectedFilePath: string | null;
    focusedPath: string;
    focusedKind?: string;
    focusedColumnIndex: number;
}

type FolderColumnNavigatorPlugin = FolderColumnNavigator;

function normalizeFolderPath(value: string): string {
    const path = value.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
    return path ? path : ROOT_PATH;
}

function clampNavigationWidth(width: number): number {
    return Math.max(MIN_NAVIGATION_WIDTH, Math.min(MAX_NAVIGATION_WIDTH, Math.round(width)));
}

function clampConfigurableColumnWidth(value: unknown, fallback: number): number {
    return typeof value === "number"
        ? Math.max(MIN_CONFIGURABLE_COLUMN_WIDTH, Math.min(MAX_CONFIGURABLE_COLUMN_WIDTH, Math.round(value)))
        : fallback;
}

function clampItemFontSize(value: unknown, fallback: number): number {
    return typeof value === "number"
        ? Math.max(MIN_ITEM_FONT_SIZE, Math.min(MAX_ITEM_FONT_SIZE, Math.round(value)))
        : fallback;
}

function clampItemNameWrapLines(value: unknown): number {
    return typeof value === "number"
        ? Math.max(MIN_ITEM_NAME_WRAP_LINES, Math.min(MAX_ITEM_NAME_WRAP_LINES, Math.round(value)))
        : DEFAULT_ITEM_NAME_WRAP_LINES;
}

function clampVerticalTreeColumns(value: unknown): number {
    return typeof value === "number"
        ? Math.max(MIN_VERTICAL_TREE_COLUMNS, Math.min(MAX_VERTICAL_TREE_COLUMNS, Math.round(value)))
        : DEFAULT_VERTICAL_TREE_COLUMNS;
}

function clampHoverPreviewDelay(value: unknown): number {
    return typeof value === "number"
        ? Math.max(MIN_HOVER_PREVIEW_DELAY_MS, Math.min(MAX_HOVER_PREVIEW_DELAY_MS, Math.round(value)))
        : DEFAULT_HOVER_PREVIEW_DELAY_MS;
}

function clampOverlayOpacity(value: unknown): number {
    return typeof value === "number"
        ? Math.max(MIN_OVERLAY_OPACITY, Math.min(MAX_OVERLAY_OPACITY, Math.round(value)))
        : DEFAULT_OVERLAY_OPACITY;
}

function cleanCustomFolderNames(value: unknown): Record<string, string> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }
    return Object.entries(value).reduce<Record<string, string>>((names, [path, name]) => {
        const normalizedPath = normalizeFolderPath(path);
        const displayName = typeof name === "string" ? name.trim() : "";
        if (normalizedPath !== ROOT_PATH && displayName) {
            names[normalizedPath] = displayName;
        }
        return names;
    }, {});
}

function clampColumnWidth(width: number, minimumWidth: number, maximumWidth: number): number {
    return Math.max(minimumWidth, Math.min(maximumWidth, Math.round(width)));
}

function isSortField(value: unknown): value is SortField {
    return value === "name" || value === "modified" || value === "created" || value === "custom";
}

function cleanStoredItemOrders(value: unknown): Record<string, string[]> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return {};
    }
    return Object.entries(value).reduce<Record<string, string[]>>((orders, [parentPath, paths]) => {
        if (!Array.isArray(paths)) {
            return orders;
        }
        const normalizedParentPath = normalizeFolderPath(parentPath);
        const cleanPaths = [...new Set(paths
            .filter((path): path is string => typeof path === "string")
            .map(path => path.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, ""))
            .filter(Boolean))];
        if (cleanPaths.length > 0) {
            orders[normalizedParentPath] = cleanPaths;
        }
        return orders;
    }, {});
}

function isSortDirection(value: unknown): value is SortDirection {
    return value === "asc" || value === "desc";
}

function isFolderIconStyle(value: unknown): value is FolderIconStyle {
    return value === "folder" || value === "chevron" || value === "none";
}

function isFileIconStyle(value: unknown): value is FileIconStyle {
    return value === "file" || value === "type" || value === "none";
}

function isFileDateDisplay(value: unknown): value is FileDateDisplay {
    return value === "none" || value === "created" || value === "modified";
}

function isThemeStyle(value: unknown): value is ThemeStyle {
    return value === "simple" || value === "colorful" || value === "journal";
}

function isColorfulPalette(value: unknown): value is ColorfulPalette {
    return value === "rainbow" || value === "ocean" || value === "forest" || value === "sunset";
}

function compareNames(a: { name: string }, b: { name: string }): number {
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}

function getTimestamp(file: TAbstractFile, field: SortField): number {
    if (!(file instanceof TFile) || field === "name") {
        return 0;
    }
    return field === "modified" ? file.stat.mtime : file.stat.ctime;
}

function filterNameMatches(name: string, query: string): boolean {
    const normalizedName = name.toLocaleLowerCase();
    const normalizedQuery = query.toLocaleLowerCase();
    return normalizedName.includes(normalizedQuery) ||
        matchPinyin(name, normalizedQuery, { precision: "first", v: true }) !== null;
}

function joinVaultPath(folder: TFolder, name: string): string {
    return folder.path === ROOT_PATH ? name : `${folder.path}/${name}`;
}

class TextInputModal extends Modal {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly title: string,
        private readonly placeholder: string,
        private readonly initialValue: string,
        private readonly submitLabel: string,
        private readonly onSubmitValue: (value: string) => Promise<void> | void,
        private readonly validateValue?: (value: string) => string | null
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle(this.title);
        const input = this.contentEl.createEl("input", {
            type: "text",
            value: this.initialValue,
            placeholder: this.placeholder,
            cls: "fcn-text-input-modal"
        });
        const validation = this.contentEl.createDiv("fcn-input-validation");
        const actions = this.contentEl.createDiv("modal-button-container");
        actions.createEl("button", { text: t("取消") }).addEventListener("click", () => this.close());
        const submitButton = actions.createEl("button", { text: this.submitLabel, cls: "mod-cta" });
        const validate = (): boolean => {
            const value = input.value.trim();
            const message = !value ? t("请输入名称。") : this.validateValue?.(value) ?? "";
            validation.setText(message);
            validation.toggleClass("is-visible", Boolean(message));
            input.toggleClass("is-invalid", Boolean(message));
            submitButton.disabled = Boolean(message);
            return !message;
        };
        const submit = (): void => {
            if (!validate()) {
                input.focus();
                return;
            }
            const value = input.value.trim();
            this.close();
            void this.onSubmitValue(value);
        };
        input.addEventListener("input", validate);
        input.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                submit();
            }
        });
        submitButton.addEventListener("click", submit);
        validate();
        window.setTimeout(() => {
            input.focus();
            input.select();
        }, 0);
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

class FolderDestinationModal extends SuggestModal<TFolder> {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly excludedPaths: Set<string>,
        private readonly onChooseFolder: (folder: TFolder) => Promise<void> | void
    ) {
        super(app);
        this.setPlaceholder(t("搜索目标目录（支持拼音）"));
        this.setInstructions([
            { command: "↑↓", purpose: t("选择目录") },
            { command: "↵", purpose: t("移动到此处") },
            { command: "esc", purpose: t("取消") }
        ]);
    }

    getSuggestions(query: string): TFolder[] {
        return [this.app.vault.getRoot(), ...this.app.vault.getAllLoadedFiles()]
            .filter((item): item is TFolder => item instanceof TFolder)
            .filter((folder, index, folders) => folders.findIndex(candidate => candidate.path === folder.path) === index)
            .filter(folder => !this.excludedPaths.has(folder.path))
            .filter(folder => !query || filterNameMatches(folder.path === ROOT_PATH ? this.app.vault.getName() : folder.path, query))
            .sort((a, b) => compareNames(a, b));
    }

    renderSuggestion(folder: TFolder, el: HTMLElement): void {
        el.setText(folder.path === ROOT_PATH ? this.app.vault.getName() : folder.path);
    }

    onChooseSuggestion(folder: TFolder): void {
        this.close();
        void this.onChooseFolder(folder);
    }
}

class GroupDestinationModal extends SuggestModal<GroupOption> {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly options: GroupOption[],
        private readonly onChooseGroup: (group: GroupOption) => Promise<void> | void
    ) {
        super(app);
        this.setPlaceholder(t("搜索分组（支持拼音）"));
        this.setInstructions([
            { command: "↑↓", purpose: t("选择分组") },
            { command: "↵", purpose: t("设置分组") },
            { command: "esc", purpose: t("取消") }
        ]);
    }

    getSuggestions(query: string): GroupOption[] {
        return this.options.filter(option => !query || filterNameMatches(option.label, query));
    }

    renderSuggestion(option: GroupOption, el: HTMLElement): void {
        el.createSpan({ text: option.label });
    }

    onChooseSuggestion(option: GroupOption): void {
        this.close();
        void this.onChooseGroup(option);
    }
}

interface PropertyTypeResolution {
    type: PropertyValueType | null;
    error: string | null;
}

interface BatchPropertyRequest {
    property: string;
    type: PropertyValueType;
    rawValue: string;
}

class PropertyNameInputSuggest extends AbstractInputSuggest<string> {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        inputEl: HTMLInputElement,
        private readonly propertyNames: string[],
        private readonly onSelectProperty: (property: string) => void
    ) {
        super(app, inputEl);
        this.limit = 50;
    }

    protected getSuggestions(query: string): string[] {
        return this.propertyNames
            .filter(property => !query || filterNameMatches(property, query))
            .slice(0, this.limit);
    }

    renderSuggestion(property: string, el: HTMLElement): void {
        el.setText(property);
    }

    selectSuggestion(property: string, _evt: MouseEvent | KeyboardEvent): void {
        this.setValue(property);
        this.onSelectProperty(property);
        this.close();
    }
}

class BatchPropertyModal extends Modal {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly propertyNames: string[],
        private readonly resolveType: (property: string) => PropertyTypeResolution,
        private readonly onSubmitRequest: (request: BatchPropertyRequest) => Promise<string | null>
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle(t("批量设置属性"));
        this.modalEl.addClass("fcn-batch-property-modal");
        const form = this.contentEl.createDiv("fcn-batch-property-form");
        form.createEl("label", { text: t("属性名") });
        const propertyInput = form.createEl("input", {
            type: "text",
            placeholder: t("输入或选择属性名")
        });
        const shortcuts = form.createDiv("fcn-property-shortcuts");
        ["group", "aliases", "tags"].forEach(property => {
            const button = shortcuts.createEl("button", { text: property, attr: { type: "button" } });
            button.addEventListener("click", () => {
                propertyInput.value = property;
                propertyInput.dispatchEvent(new Event("input"));
                valueInput.focus();
            });
        });
        form.createEl("label", { text: t("属性类型") });
        const typeSelect = form.createEl("select");
        ([
            ["text", t("文本")],
            ["list", t("列表（追加）")],
            ["number", t("数字")],
            ["checkbox", t("复选框")],
            ["date", t("日期")],
            ["datetime", t("日期时间")]
        ] as Array<[PropertyValueType, string]>).forEach(([value, label]) => {
            typeSelect.createEl("option", { value, text: label });
        });
        form.createEl("label", { text: t("属性值") });
        const valueInput = form.createEl("input", {
            type: "text",
            placeholder: t("列表值可使用逗号分隔")
        });
        const hint = form.createDiv("fcn-property-type-hint");
        const validation = form.createDiv("fcn-input-validation");
        const actions = this.contentEl.createDiv("modal-button-container");
        actions.createEl("button", { text: t("取消") }).addEventListener("click", () => this.close());
        const submitButton = actions.createEl("button", { text: t("设置"), cls: "mod-cta" });

        const updatePropertyType = (): void => {
            const property = propertyInput.value.trim();
            const resolution = property ? this.resolveType(property) : { type: null, error: null };
            const defaultType: PropertyValueType = property === "aliases" || property === "tags" ? "list" : "text";
            typeSelect.value = resolution.type ?? defaultType;
            typeSelect.disabled = Boolean(resolution.type);
            hint.setText(resolution.error
                ? resolution.error
                : resolution.type
                    ? t("已根据现有属性识别为“{0}”。", [typeSelect.selectedOptions[0]?.text ?? typeSelect.value])
                    : t("新属性可自行选择类型。"));
            hint.toggleClass("is-error", Boolean(resolution.error));
            submitButton.disabled = Boolean(resolution.error) || !property;
        };
        propertyInput.addEventListener("input", updatePropertyType);
        new PropertyNameInputSuggest(this.app, propertyInput, this.propertyNames, () => updatePropertyType());
        const submit = async (): Promise<void> => {
            const property = propertyInput.value.trim();
            const rawValue = valueInput.value.trim();
            const resolution = property ? this.resolveType(property) : { type: null, error: null };
            const message = !property
                ? t("请输入属性名。")
                : resolution.error
                    ? resolution.error
                    : !rawValue ? t("请输入属性值。") : "";
            validation.setText(message);
            validation.toggleClass("is-visible", Boolean(message));
            if (message) {
                return;
            }
            submitButton.disabled = true;
            const error = await this.onSubmitRequest({
                property,
                type: typeSelect.value as PropertyValueType,
                rawValue
            });
            if (error) {
                validation.setText(error);
                validation.addClass("is-visible");
                submitButton.disabled = false;
                return;
            }
            this.close();
        };
        [propertyInput, valueInput].forEach(input => input.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                event.preventDefault();
                void submit();
            }
        }));
        submitButton.addEventListener("click", () => void submit());
        updatePropertyType();
        window.setTimeout(() => propertyInput.focus(), 0);
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

class ConfirmationModal extends Modal {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly title: string,
        private readonly message: string,
        private readonly confirmLabel: string,
        private readonly onConfirm: () => Promise<void> | void
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle(this.title);
        this.contentEl.createEl("p", { text: this.message });
        const actions = this.contentEl.createDiv("modal-button-container");
        actions.createEl("button", { text: t("取消") }).addEventListener("click", () => this.close());
        const confirm = actions.createEl("button", { text: this.confirmLabel, cls: "mod-warning" });
        confirm.addEventListener("click", () => {
            this.close();
            void this.onConfirm();
        });
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

class PropertyUpdateSummaryModal extends Modal {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly property: string,
        private readonly results: Array<{ path: string; value: string }>
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle(t("属性修改完成"));
        this.contentEl.createEl("p", {
            text: t("已修改 {0} 个 Markdown 文件，以下为“{1}”的最新值：", [this.results.length, this.property])
        });
        const list = this.contentEl.createDiv("fcn-property-summary-list");
        this.results.forEach(result => {
            const row = list.createDiv("fcn-property-summary-item");
            row.createDiv({ text: result.path, cls: "fcn-property-summary-path" });
            row.createDiv({ text: result.value, cls: "fcn-property-summary-value" });
        });
        const actions = this.contentEl.createDiv("modal-button-container");
        actions.createEl("button", { text: t("完成"), cls: "mod-cta" }).addEventListener("click", () => this.close());
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

class FolderPathInputSuggest extends AbstractInputSuggest<TFolder> {
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        inputEl: HTMLInputElement,
        private readonly onSelectFolder: (folder: TFolder) => void
    ) {
        super(app, inputEl);
        this.limit = 100;
    }

    protected getSuggestions(query: string): TFolder[] {
        const normalizedQuery = query.trim();
        return this.app.vault.getAllLoadedFiles()
            .filter((item): item is TFolder => item instanceof TFolder)
            .filter(folder => folder.path !== ROOT_PATH)
            .filter(folder => !normalizedQuery || filterNameMatches(folder.path, normalizedQuery))
            .sort((left, right) => compareNames({ name: left.path }, { name: right.path }));
    }

    renderSuggestion(folder: TFolder, el: HTMLElement): void {
        el.setText(folder.path);
    }

    selectSuggestion(folder: TFolder, _evt: MouseEvent | KeyboardEvent): void {
        this.setValue(folder.path);
        this.onSelectFolder(folder);
        this.close();
    }
}

function cleanGlobPatternList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value
        .filter((pattern): pattern is string => typeof pattern === "string")
        .map(pattern => pattern.trim().replace(/\\/g, "/").replace(/^\.\/+/, ""))
        .filter(Boolean))];
}

function cleanCalendarRuleList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value
        .filter((entry): entry is string => typeof entry === "string")
        .map(entry => entry.trim())
        .filter(Boolean))];
}

function cleanFileExtensionList(value: unknown): string[] {
    return [...new Set(cleanTextList(value)
        .map(extension => extension.replace(/^\.+/, "").toLocaleLowerCase())
        .filter(Boolean))];
}

function cleanStoredColumnWidths(
    value: unknown,
    minimumWidth: number,
    maximumWidth: number
): Record<string, number> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return {};
    }
    return Object.entries(value).reduce<Record<string, number>>((result, [path, width]) => {
        if (typeof width !== "number" || !Number.isFinite(width)) {
            return result;
        }
        result[normalizeFolderPath(path)] = clampColumnWidth(width, minimumWidth, maximumWidth);
        return result;
    }, {});
}

function cleanTextList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return [...new Set(value
        .filter((entry): entry is string => typeof entry === "string")
        .map(entry => entry.trim())
        .filter(Boolean))];
}

function formatCalendarDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarDateKeyFromParts(year: number, month: number, day: number): string | null {
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null;
    }
    return formatCalendarDate(date);
}

function extractCalendarDateKeys(value: unknown): string[] {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return [formatCalendarDate(value)];
    }
    if (typeof value === "number" && Number.isFinite(value)) {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? [] : [formatCalendarDate(date)];
    }
    if (Array.isArray(value)) {
        return value.flatMap(entry => extractCalendarDateKeys(entry));
    }
    if (typeof value !== "string") {
        return [];
    }

    const dateKeys = new Set<string>();
    const separatedMatches = value.matchAll(/(\d{4})\s*(?:[-/.年])\s*(\d{1,2})\s*(?:[-/.月])\s*(\d{1,2})\s*(?:日)?/g);
    for (const match of separatedMatches) {
        const key = calendarDateKeyFromParts(Number(match[1]), Number(match[2]), Number(match[3]));
        if (key) {
            dateKeys.add(key);
        }
    }
    const compactMatches = value.matchAll(/(?:^|[^\d])(\d{4})(\d{2})(\d{2})(?!\d)/g);
    for (const match of compactMatches) {
        const key = calendarDateKeyFromParts(Number(match[1]), Number(match[2]), Number(match[3]));
        if (key) {
            dateKeys.add(key);
        }
    }
    return [...dateKeys];
}

function filenamePatternToDateMatcher(pattern: string): { expression: RegExp; tokens: string[] } | null {
    const tokens: string[] = [];
    let expression = "^";
    for (let index = 0; index < pattern.length;) {
        const token = ["YYYY", "MM", "DD"].find(candidate => pattern.startsWith(candidate, index));
        if (token) {
            tokens.push(token);
            expression += token === "YYYY" ? "(\\d{4})" : "(\\d{2})";
            index += token.length;
            continue;
        }
        const character = pattern[index];
        expression += character === "*" ? ".*" : /[\\^$+?.()|{}[\]]/.test(character) ? `\\${character}` : character;
        index += 1;
    }
    return ["YYYY", "MM", "DD"].every(token => tokens.includes(token))
        ? { expression: new RegExp(`${expression}$`), tokens }
        : null;
}


class DateMatchedFilesModal extends Modal {
    private virtualList: CalendarVirtualList<TFile> | null = null;
    constructor(
        app: FolderColumnNavigatorPlugin["app"],
        private readonly date: Date,
        private readonly files: TFile[],
        private readonly onChooseFile: (file: TFile) => Promise<void> | void,
        private readonly onCreate?: () => void
    ) {
        super(app);
    }

    onOpen(): void {
        this.modalEl.addClass("fcn-date-match-modal");
        this.setTitle(t("{0} 的文件", [formatCalendarDate(this.date)]));
        this.contentEl.createEl("p", {
            text: t("找到 {0} 个匹配文件，请选择要打开的文件。", [this.files.length]),
            cls: "fcn-date-match-modal-description"
        });
        const list = this.contentEl.createDiv("fcn-date-match-modal-list");
        list.setAttribute("aria-label", t("{0} 的匹配文件", [formatCalendarDate(this.date)]));
        if (this.onCreate) {
            const button = list.createEl("button", { text: t("+ 创建每日笔记"), cls: "fcn-date-match-modal-item" });
            button.addEventListener("click", () => { this.close(); this.onCreate?.(); });
        }
        this.virtualList = new CalendarVirtualList(list, this.files, (file, parent) => {
            const row = parent.createEl("button", {
                cls: "fcn-date-match-modal-item",
                attr: { type: "button", "aria-label": t("打开 {0}", [file.path]) }
            });
            const icon = row.createSpan("fcn-item-icon");
            setIcon(icon, "file-text");
            const text = row.createDiv("fcn-date-match-modal-text");
            text.createSpan({ text: file.name, cls: "fcn-date-match-modal-name" });
            const parentPath = file.parent?.path ?? ROOT_PATH;
            text.createSpan({
                text: parentPath === ROOT_PATH ? this.app.vault.getName() : parentPath,
                cls: "fcn-date-match-modal-path",
                attr: { title: file.path }
            });
            row.addEventListener("click", () => {
                this.close();
                void this.onChooseFile(file);
            });
            return row;
        });
    }

    onClose(): void {
        this.virtualList?.dispose(); this.virtualList = null;
        this.modalEl.removeClass("fcn-date-match-modal");
        this.contentEl.empty();
    }
}

function globPatternToRegExp(pattern: string): RegExp {
    let expression = "^";
    for (let index = 0; index < pattern.length; index += 1) {
        const character = pattern[index];
        if (character === "*" && pattern[index + 1] === "*") {
            if (pattern[index + 2] === "/") {
                expression += "(?:.*/)?";
                index += 2;
            } else {
                expression += ".*";
                index += 1;
            }
            continue;
        }
        if (character === "/" && pattern[index + 1] === "*" && pattern[index + 2] === "*" && index + 3 === pattern.length) {
            expression += "(?:/.*)?";
            index += 2;
            continue;
        }
        if (character === "*") {
            expression += "[^/]*";
            continue;
        }
        if (character === "?") {
            expression += "[^/]";
            continue;
        }
        expression += /[\\^$+?.()|{}[\]]/.test(character) ? `\\${character}` : character;
    }
    return new RegExp(`${expression}$`);
}

export default class FolderColumnNavigator extends Plugin {
    settings: FolderColumnNavigatorSettings = { ...DEFAULT_SETTINGS };
    holidays = new MainlandHolidayCalendar();
    private holidayUpdateBusy = false;
    private readonly views = new Set<FolderColumnNavigatorView>();
    private readonly hiddenPatternMatchers = new Map<string, RegExp>();
    private readonly themeStyleReapplyTimers = new Set<number>();
    private settingsTab: FolderColumnNavigatorSettingTab | null = null;
    private vaultRefreshTimer: number | null = null;
    private calendarIndex: CalendarFileIndex<TFile> | null = null;
    private calendarIndexRules = "";
    private calendarIndexAssociations: Record<string, string> = {};
    private resolveCalendarLayout: (() => void) | null = null;
    private readonly calendarLayoutReady = new Promise<void>(resolve => { this.resolveCalendarLayout = resolve; });

    async onload(): Promise<void> {
        await this.loadSettings();

        // Style Settings may restore an older class after this plugin loads.
        // Re-apply the saved plugin choice through the initial layout work so
        // the plugin settings remain the source of truth on every startup.
        this.app.workspace.trigger("parse-style-settings");
        this.applyThemeStyle();
        this.scheduleThemeStyleReapply();

        this.registerView(VIEW_TYPE, leaf => {
            const view = new FolderColumnNavigatorView(leaf, this);
            this.views.add(view);
            return view;
        });
        this.registerView(CALENDAR_VIEW_TYPE, leaf => {
            const view = new FolderColumnNavigatorView(leaf, this, true);
            this.views.add(view);
            return view;
        });
        this.registerHoverLinkSource("folder-column-navigator", {
            display: t("目录文件列表"),
            defaultMod: false
        });

        this.registerEvent(this.app.vault.on("rename", (item, oldPath) => {
            void this.handleItemRename(item, oldPath);
        }));

        this.addRibbonIcon("folder-tree", t("打开目录文件列表"), () => {
            void this.activateView();
        });
        this.addCommand({
            id: "open",
            name: t("打开目录文件列表"),
            callback: () => void this.activateView()
        });
        this.addCommand({
            id: "reveal-active-file",
            name: t("定位当前笔记"),
            callback: () => this.views.forEach(view => view.revealActiveFile())
        });
        this.addCommand({
            id: "open-calendar",
            name: t("打开独立日历视图"),
            callback: () => void this.activateCalendarView()
        });
        this.settingsTab = new FolderColumnNavigatorSettingTab(this.app, this);
        this.addSettingTab(this.settingsTab);
        // Obsidian emits create for every discovered file during vault load.
        // Do not subscribe to that startup stream; refresh once after layout.
        this.app.workspace.onLayoutReady(() => {
            if (!this.settingsTab) return;
            this.resolveCalendarLayout?.(); this.resolveCalendarLayout = null;
            // Declarative definitions are cached when the tab is registered,
            // before vault discovery may have populated the root folders.
            // Refresh that snapshot once after loading even while hidden. Later
            // event batches still use updateIfVisible to avoid costly rebuilds.
            this.settingsTab.update();
            this.registerEvent(this.app.vault.on("create", item => {
                if (item instanceof TFile) this.calendarIndex?.update(item);
                this.scheduleVaultRefresh();
            }));
            this.registerEvent(this.app.vault.on("modify", file => {
                if (file instanceof TFile) this.calendarIndex?.update(file);
                this.scheduleVaultRefresh();
            }));
            this.registerEvent(this.app.vault.on("delete", item => {
                this.calendarIndex?.remove(item.path, item instanceof TFolder);
                this.scheduleVaultRefresh();
            }));
            this.registerEvent(this.app.metadataCache.on("changed", file => {
                this.calendarIndex?.update(file); this.scheduleVaultRefresh();
            }));
            this.registerEvent(this.app.metadataCache.on("resolved", () => this.scheduleVaultRefresh()));
            this.scheduleVaultRefresh();
        });
    }

    onunload(): void {
        this.calendarIndex?.dispose(); this.calendarIndex = null;
        this.resolveCalendarLayout?.(); this.resolveCalendarLayout = null;
        if (this.vaultRefreshTimer !== null) {
            window.clearTimeout(this.vaultRefreshTimer);
            this.vaultRefreshTimer = null;
        }
        this.themeStyleReapplyTimers.forEach(timer => window.clearTimeout(timer));
        this.themeStyleReapplyTimers.clear();
        this.views.clear();
        this.settingsTab = null;
    }

    async loadSettings(): Promise<void> {
        const saved = (await this.loadData()) as (Partial<FolderColumnNavigatorSettings> & { pinnedPaths?: unknown }) | null;
        const { pinnedPaths: _legacyPinnedPaths, ...storedSettings } = saved ?? {};
        const legacyPropertyDisplayNames = typeof saved?.usePropertyDisplayNames === "boolean"
            ? saved.usePropertyDisplayNames
            : DEFAULT_SETTINGS.usePropertyDisplayNames;
        const legacyCalendarPresentation = (saved as { calendarPresentation?: unknown } | null)?.calendarPresentation;
        const columnMinWidth = clampConfigurableColumnWidth(saved?.columnMinWidth, DEFAULT_COLUMN_MIN_WIDTH);
        const columnMaxWidth = Math.max(
            columnMinWidth,
            clampConfigurableColumnWidth(saved?.columnMaxWidth, DEFAULT_COLUMN_MAX_WIDTH)
        );
        this.settings = {
            ...DEFAULT_SETTINGS,
            ...storedSettings,
            hiddenRootPaths: this.cleanPathList(saved?.hiddenRootPaths),
            customFolders: this.cleanPathList(saved?.customFolders).filter(path => path !== ROOT_PATH),
            customFolderNames: cleanCustomFolderNames(saved?.customFolderNames),
            rootFolderOrder: this.cleanPathList(saved?.rootFolderOrder).filter(path => path !== ROOT_PATH),
            navigationOrder: this.cleanPathList(saved?.navigationOrder).filter(path => path !== ROOT_PATH),
            hiddenPatterns: cleanGlobPatternList(saved?.hiddenPatterns),
            enableHoverPreview: typeof saved?.enableHoverPreview === "boolean"
                ? saved.enableHoverPreview
                : DEFAULT_SETTINGS.enableHoverPreview,
            hoverPreviewFolderNotes: typeof saved?.hoverPreviewFolderNotes === "boolean"
                ? saved.hoverPreviewFolderNotes
                : DEFAULT_SETTINGS.hoverPreviewFolderNotes,
            hoverPreviewDelayMs: clampHoverPreviewDelay(saved?.hoverPreviewDelayMs),
            contextMenuOpacity: clampOverlayOpacity(saved?.contextMenuOpacity),
            hoverPreviewOpacity: clampOverlayOpacity(saved?.hoverPreviewOpacity),
            rootFolderFontSize: clampItemFontSize(saved?.rootFolderFontSize, DEFAULT_ROOT_FOLDER_FONT_SIZE),
            fileNameFontSize: clampItemFontSize(saved?.fileNameFontSize, DEFAULT_FILE_NAME_FONT_SIZE),
            wrapItemNames: typeof saved?.wrapItemNames === "boolean"
                ? saved.wrapItemNames
                : DEFAULT_SETTINGS.wrapItemNames,
            showItemSeparators: typeof saved?.showItemSeparators === "boolean"
                ? saved.showItemSeparators
                : DEFAULT_SETTINGS.showItemSeparators,
            wrapItemNameMaxLines: clampItemNameWrapLines(saved?.wrapItemNameMaxLines),
            alignFileTreeNames: typeof saved?.alignFileTreeNames === "boolean"
                ? saved.alignFileTreeNames
                : DEFAULT_SETTINGS.alignFileTreeNames,
            showFolderNotes: typeof saved?.showFolderNotes === "boolean"
                ? saved.showFolderNotes
                : DEFAULT_SETTINGS.showFolderNotes,
            folderNoteMatchFolderName: typeof saved?.folderNoteMatchFolderName === "boolean"
                ? saved.folderNoteMatchFolderName
                : DEFAULT_SETTINGS.folderNoteMatchFolderName,
            folderNoteMatchSpecialName: typeof saved?.folderNoteMatchSpecialName === "boolean"
                ? saved.folderNoteMatchSpecialName
                : DEFAULT_SETTINGS.folderNoteMatchSpecialName,
            folderNoteSpecialNames: cleanTextList(saved?.folderNoteSpecialNames),
            folderNoteMetadataKeys: cleanTextList(saved?.folderNoteMetadataKeys),
            fileMetadataKeys: cleanTextList(saved?.fileMetadataKeys),
            showMetadataNames: typeof saved?.showMetadataNames === "boolean"
                ? saved.showMetadataNames
                : DEFAULT_SETTINGS.showMetadataNames,
            usePropertyDisplayNames: typeof saved?.usePropertyDisplayNames === "boolean"
                ? saved.usePropertyDisplayNames
                : DEFAULT_SETTINGS.usePropertyDisplayNames,
            itemDisplayProperty: typeof saved?.itemDisplayProperty === "string"
                ? saved.itemDisplayProperty.trim()
                : DEFAULT_SETTINGS.itemDisplayProperty,
            useRootFolderPropertyNames: typeof saved?.useRootFolderPropertyNames === "boolean"
                ? saved.useRootFolderPropertyNames
                : legacyPropertyDisplayNames,
            useFolderTreePropertyNames: typeof saved?.useFolderTreePropertyNames === "boolean"
                ? saved.useFolderTreePropertyNames
                : legacyPropertyDisplayNames,
            useFilePropertyNames: typeof saved?.useFilePropertyNames === "boolean"
                ? saved.useFilePropertyNames
                : legacyPropertyDisplayNames,
            fileDateDisplay: isFileDateDisplay(saved?.fileDateDisplay)
                ? saved.fileDateDisplay
                : DEFAULT_SETTINGS.fileDateDisplay,
            hideFileExtensions: typeof saved?.hideFileExtensions === "boolean"
                ? saved.hideFileExtensions
                : DEFAULT_SETTINGS.hideFileExtensions,
            themeStyle: isThemeStyle(saved?.themeStyle)
                ? saved.themeStyle
                : DEFAULT_SETTINGS.themeStyle,
            colorfulPalette: isColorfulPalette(saved?.colorfulPalette)
                ? saved.colorfulPalette
                : DEFAULT_SETTINGS.colorfulPalette,
            rainbowFolders: typeof saved?.rainbowFolders === "boolean"
                ? saved.rainbowFolders
                : DEFAULT_SETTINGS.rainbowFolders,
            navigationWidth: clampNavigationWidth(
                typeof saved?.navigationWidth === "number" ? saved.navigationWidth : DEFAULT_NAVIGATION_WIDTH
            ),
            sortField: isSortField(saved?.sortField) ? saved.sortField : DEFAULT_SETTINGS.sortField,
            sortDirection: isSortDirection(saved?.sortDirection) ? saved.sortDirection : DEFAULT_SETTINGS.sortDirection,
            customItemOrders: cleanStoredItemOrders(saved?.customItemOrders),
            groupItems: typeof saved?.groupItems === "boolean"
                ? saved.groupItems
                : DEFAULT_SETTINGS.groupItems,
            groupProperty: typeof saved?.groupProperty === "string"
                ? saved.groupProperty.trim()
                : DEFAULT_SETTINGS.groupProperty,
            groupArchiveNames: cleanTextList(saved?.groupArchiveNames),
            groupSortDirection: isSortDirection(saved?.groupSortDirection)
                ? saved.groupSortDirection
                : DEFAULT_SETTINGS.groupSortDirection,
            pinnedGroups: cleanTextList(saved?.pinnedGroups),
            showRootFoldersAtTop: typeof saved?.showRootFoldersAtTop === "boolean"
                ? saved.showRootFoldersAtTop
                : DEFAULT_SETTINGS.showRootFoldersAtTop,
            rootFolderVisibleRows: typeof saved?.rootFolderVisibleRows === "number"
                ? Math.max(1, Math.min(8, Math.round(saved.rootFolderVisibleRows)))
                : DEFAULT_SETTINGS.rootFolderVisibleRows,
            verticalTreeEnabled: typeof saved?.verticalTreeEnabled === "boolean"
                ? saved.verticalTreeEnabled
                : DEFAULT_SETTINGS.verticalTreeEnabled,
            openFoldersInCurrentColumn: typeof saved?.openFoldersInCurrentColumn === "boolean"
                ? saved.openFoldersInCurrentColumn : DEFAULT_SETTINGS.openFoldersInCurrentColumn,
            columnClickAlignment: cleanColumnClickAlignment(saved?.columnClickAlignment, saved?.scrollToNextColumnOnClick),
            currentColumnStart: typeof saved?.currentColumnStart === "number"
                ? Math.max(1, Math.min(8, Math.round(saved.currentColumnStart) || DEFAULT_SETTINGS.currentColumnStart)) : DEFAULT_SETTINGS.currentColumnStart,
            verticalTreeMaxColumns: clampVerticalTreeColumns(saved?.verticalTreeMaxColumns),
            verticalTreeCollapseSiblings: typeof saved?.verticalTreeCollapseSiblings === "boolean"
                ? saved.verticalTreeCollapseSiblings
                : DEFAULT_SETTINGS.verticalTreeCollapseSiblings,
            showItemMetadata: typeof saved?.showItemMetadata === "boolean"
                ? saved.showItemMetadata
                : DEFAULT_SETTINGS.showItemMetadata,
            showExtensionMenuItems: typeof saved?.showExtensionMenuItems === "boolean"
                ? saved.showExtensionMenuItems
                : DEFAULT_SETTINGS.showExtensionMenuItems,
            folderIconStyle: isFolderIconStyle(saved?.folderIconStyle)
                ? saved.folderIconStyle
                : DEFAULT_SETTINGS.folderIconStyle,
            fileIconStyle: isFileIconStyle(saved?.fileIconStyle)
                ? saved.fileIconStyle
                : DEFAULT_SETTINGS.fileIconStyle,
            columnMinWidth,
            columnMaxWidth,
            columnWidths: cleanStoredColumnWidths(saved?.columnWidths, columnMinWidth, columnMaxWidth),
            showCalendarAtBottom: typeof saved?.showCalendarAtBottom === "boolean"
                ? saved.showCalendarAtBottom
                : legacyCalendarPresentation === undefined ? DEFAULT_SETTINGS.showCalendarAtBottom : legacyCalendarPresentation !== "separate",
            calendarShowFileIcons: typeof saved?.calendarShowFileIcons === "boolean"
                ? saved.calendarShowFileIcons
                : DEFAULT_SETTINGS.calendarShowFileIcons,
            calendarOpenSingleMatch: typeof saved?.calendarOpenSingleMatch === "boolean"
                ? saved.calendarOpenSingleMatch
                : DEFAULT_SETTINGS.calendarOpenSingleMatch,
            calendarSearchPaths: this.cleanPathList(saved?.calendarSearchPaths).filter(path => path !== ROOT_PATH),
            calendarMatchCreatedDate: typeof saved?.calendarMatchCreatedDate === "boolean"
                ? saved.calendarMatchCreatedDate
                : DEFAULT_SETTINGS.calendarMatchCreatedDate,
            calendarMatchModifiedDate: typeof saved?.calendarMatchModifiedDate === "boolean"
                ? saved.calendarMatchModifiedDate
                : DEFAULT_SETTINGS.calendarMatchModifiedDate,
            calendarMatchFrontmatter: typeof saved?.calendarMatchFrontmatter === "boolean"
                ? saved.calendarMatchFrontmatter
                : DEFAULT_SETTINGS.calendarMatchFrontmatter,
            calendarFrontmatterKeys: cleanCalendarRuleList(saved?.calendarFrontmatterKeys),
            calendarMatchFilename: typeof saved?.calendarMatchFilename === "boolean"
                ? saved.calendarMatchFilename
                : DEFAULT_SETTINGS.calendarMatchFilename,
            calendarFilenamePatterns: cleanCalendarRuleList(saved?.calendarFilenamePatterns),
            calendarFileExtensions: cleanFileExtensionList(saved?.calendarFileExtensions),
            dailyNote: cleanDailyNoteConfig(saved?.dailyNote),
            calendarCreatedNotes: Object.fromEntries(Object.entries(saved?.calendarCreatedNotes ?? {})
                .filter(([, date]) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)))
        };

        const rootFolderPaths = new Set(this.getRootFolders().map(folder => folder.path));
        this.settings.customFolders = this.settings.customFolders.filter(path => !rootFolderPaths.has(path));
        this.settings.navigationOrder = this.settings.navigationOrder.filter(path => !rootFolderPaths.has(path) || this.settings.rootFolderOrder.includes(path));

        if (this.settings.calendarFrontmatterKeys.length === 0 && saved?.calendarFrontmatterKeys === undefined) {
            this.settings.calendarFrontmatterKeys = [...DEFAULT_SETTINGS.calendarFrontmatterKeys];
        }
        if (this.settings.calendarFilenamePatterns.length === 0 && saved?.calendarFilenamePatterns === undefined) {
            this.settings.calendarFilenamePatterns = [...DEFAULT_SETTINGS.calendarFilenamePatterns];
        }
        if (this.settings.calendarFileExtensions.length === 0 && saved?.calendarFileExtensions === undefined) {
            this.settings.calendarFileExtensions = [...DEFAULT_SETTINGS.calendarFileExtensions];
        }
        this.settings.calendarShowHolidays = typeof saved?.calendarShowHolidays === "boolean" ? saved.calendarShowHolidays : true;
        this.settings.holidayOnlineUpdate = saved?.holidayOnlineUpdate === true;
        this.settings.holidayCache = cleanHolidayCache(saved?.holidayCache);
        this.holidays = new MainlandHolidayCalendar(this.settings.holidayCache);
        if (this.settings.folderNoteSpecialNames.length === 0 && saved?.folderNoteSpecialNames === undefined) {
            this.settings.folderNoteSpecialNames = [...DEFAULT_SETTINGS.folderNoteSpecialNames];
        }
        if (this.settings.groupArchiveNames.length === 0 && saved?.groupArchiveNames === undefined) {
            this.settings.groupArchiveNames = [...DEFAULT_SETTINGS.groupArchiveNames];
        }
    }

    async saveSettings(updateSettings = true): Promise<void> {
        await this.saveData(this.settings);
        if (this.calendarIndex) this.configureCalendarIndex();
        this.refreshViews(updateSettings);
    }

    /** Creating/closing a file-tree view never starts the date index. Only a
     * visible calendar asks for it; all calendar views share the same instance. */
    getCalendarIndex(): CalendarFileIndex<TFile> {
        if (!this.calendarIndex) {
            const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
            const app = this.app;
            this.calendarIndex = new CalendarFileIndex(function* () {
                // Snapshot each folder separately: a delete during a task yield
                // must not shift a live array iterator past the next file.
                const stack = [app.vault.getRoot().children.slice()[Symbol.iterator]()];
                while (stack.length) {
                    const next = stack[stack.length - 1].next();
                    if (next.done) { stack.pop(); continue; }
                    if (next.value instanceof TFolder) stack.push(next.value.children.slice()[Symbol.iterator]());
                    else if (next.value instanceof TFile) yield next.value;
                }
            }, () => [], (a, b) => collator.compare(a.path, b.path));
            this.configureCalendarIndex();
        }
        return this.calendarIndex;
    }

    async queryCalendarDates(start: string, end: string): Promise<Map<string, TFile[]>> {
        const index = this.getCalendarIndex();
        // Restored calendar leaves can open before file discovery completes.
        // Do not seed a permanently incomplete index from that partial tree.
        await this.calendarLayoutReady;
        return index.query(start, end);
    }

    private configureCalendarIndex(): void {
        const index = this.calendarIndex;
        if (!index) return;
        const settings = this.settings;
        // Only matching-rule changes invalidate the whole index. Visual settings,
        // column widths, holiday data and creation templates do not.
        const rules = JSON.stringify([settings.hiddenPatterns, settings.calendarSearchPaths, settings.calendarFileExtensions,
            settings.calendarMatchCreatedDate, settings.calendarMatchModifiedDate, settings.calendarMatchFrontmatter,
            settings.calendarFrontmatterKeys, settings.calendarMatchFilename, settings.calendarFilenamePatterns]);
        if (rules !== this.calendarIndexRules) {
            this.calendarIndexRules = rules;
            const patterns = settings.calendarFilenamePatterns.map(filenamePatternToDateMatcher).filter((value): value is NonNullable<typeof value> => value !== null);
            index.reset(file => {
                if (this.isHiddenByPattern(file.path)) return [];
                const keys = new Set<string>();
                const associated = this.settings.calendarCreatedNotes[file.path];
                if (associated) keys.add(associated);
                const inScope = (!settings.calendarSearchPaths.length || settings.calendarSearchPaths.some(path => file.path.startsWith(`${path}/`))) &&
                    (!settings.calendarFileExtensions.length || settings.calendarFileExtensions.includes(file.extension.toLocaleLowerCase()));
                if (!inScope) return keys;
                if (settings.calendarMatchCreatedDate) keys.add(formatCalendarDate(new Date(file.stat.ctime)));
                if (settings.calendarMatchModifiedDate) keys.add(formatCalendarDate(new Date(file.stat.mtime)));
                if (settings.calendarMatchFrontmatter) {
                    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
                    settings.calendarFrontmatterKeys.forEach(key => extractCalendarDateKeys(frontmatter?.[key]).forEach(date => keys.add(date)));
                }
                if (settings.calendarMatchFilename) for (const matcher of patterns) {
                    const match = matcher.expression.exec(file.basename);
                    if (!match) continue;
                    const values: Record<string, string> = {};
                    matcher.tokens.forEach((token, i) => { values[token] = match[i + 1]; });
                    const date = calendarDateKeyFromParts(Number(values.YYYY), Number(values.MM), Number(values.DD));
                    if (date) keys.add(date);
                }
                return keys;
            });
        }
        const current = settings.calendarCreatedNotes;
        for (const path of new Set([...Object.keys(this.calendarIndexAssociations), ...Object.keys(current)])) {
            if (this.calendarIndexAssociations[path] === current[path]) continue;
            const file = this.app.vault.getAbstractFileByPath(path);
            if (file instanceof TFile) index.update(file); else index.remove(path);
        }
        this.calendarIndexAssociations = { ...current };
    }

    /** Explicit opt-in update, isolated from vault scans and rule-editor drafts.
     * Persist first; failed downloads or writes keep the previous valid cache. */
    async updateHolidayData(year: number): Promise<void> {
        if (this.holidayUpdateBusy) throw new Error(t("正在更新节假日数据，请稍候。"));
        this.holidayUpdateBusy = true;
        try {
            const data = await fetchHolidayYear(year, this.settings.holidayOnlineUpdate, async url => {
                let timer: ReturnType<typeof setTimeout> | undefined;
                try {
                    const response = await Promise.race([
                        requestUrl({ url, method: "GET", throw: false }),
                        new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error(t("节假日数据请求超时。"))), 15000); })
                    ]);
                    if (response.status !== 200) throw new Error(t("{0} 年数据未发布或暂时无法获取（HTTP {1}）。", [year, response.status]));
                    if (response.text.length > 150000) throw new Error(t("节假日数据过大，已拒绝更新。"));
                    return JSON.parse(response.text) as unknown;
                } finally { if (timer !== undefined) clearTimeout(timer); }
            });
            const previous = this.settings.holidayCache;
            this.settings.holidayCache = { ...previous, [year]: { data, updatedAt: new Date().toISOString() } };
            try { await this.saveData(this.settings); }
            catch (error) { this.settings.holidayCache = previous; throw error; }
            this.holidays = new MainlandHolidayCalendar(this.settings.holidayCache);
            this.views.forEach(view => view.refreshDailyNoteCreationUi());
        } finally { this.holidayUpdateBusy = false; }
    }

    refreshHolidayUi(): void {
        this.views.forEach(view => view.refreshDailyNoteCreationUi());
    }

    /** Creation templates do not change matching rules. Never rescan the vault
     * or rebuild the active editor just to save its draft. */
    async saveDailyNoteConfig(config: DailyNoteConfig): Promise<void> {
        const previous = this.settings.dailyNote;
        this.settings.dailyNote = { ...config };
        try { await this.saveData(this.settings); }
        catch (error) { this.settings.dailyNote = previous; throw error; }
        if (previous.enabled !== config.enabled) {
            this.views.forEach(view => view.refreshDailyNoteCreationUi());
        }
    }

    /**
     * Themes need a document-level class because context menus are rendered in
     * Obsidian's portal outside the individual view container.
     */
    applyThemeStyle(): void {
        document.body.classList.remove(...Object.values(THEME_STYLE_CLASSES));
        document.body.classList.add(THEME_STYLE_CLASSES[this.settings.themeStyle]);
        document.body.dataset.fcnColorfulPalette = this.settings.colorfulPalette;
        document.body.classList.toggle("fcn-rainbow-folders-disabled", !this.settings.rainbowFolders);
        this.applyOverlayOpacity();
    }

    /**
     * Style Settings restores classes asynchronously during startup. Reapplying
     * the saved plugin choice for that short window prevents a stale external
     * class from changing the visible theme after the settings page reports a
     * different selection.
     */
    private scheduleThemeStyleReapply(): void {
        this.themeStyleReapplyTimers.forEach(timer => window.clearTimeout(timer));
        this.themeStyleReapplyTimers.clear();
        [0, 100, 450, 1000, 2000].forEach(delay => {
            const timer = window.setTimeout(() => {
                this.themeStyleReapplyTimers.delete(timer);
                this.applyThemeStyle();
            }, delay);
            this.themeStyleReapplyTimers.add(timer);
        });
    }

    /**
     * Both overlays are portalled outside a view, so their configurable CSS
     * variables belong on the document body. setCssProps avoids static inline
     * style assignments while keeping current popovers in sync immediately.
     */
    applyOverlayOpacity(): void {
        document.body.setCssProps({
            "--fcn-context-menu-opacity": `${this.settings.contextMenuOpacity}%`,
            "--fcn-hover-preview-opacity": `${this.settings.hoverPreviewOpacity}%`
        });
    }

    async updateThemeStyle(themeStyle: ThemeStyle): Promise<void> {
        this.settings.themeStyle = themeStyle;
        this.applyThemeStyle();
        this.scheduleThemeStyleReapply();
        await this.saveSettings();
    }

    async updateColorfulPalette(palette: ColorfulPalette): Promise<void> {
        this.settings.colorfulPalette = palette;
        this.applyThemeStyle();
        await this.saveSettings();
    }

    async updateSort(field: SortField, direction: SortDirection = this.settings.sortDirection): Promise<void> {
        this.settings.sortField = field;
        this.settings.sortDirection = direction;
        await this.saveSettings();
    }

    async toggleSortDirection(): Promise<void> {
        if (this.settings.sortField === "custom") {
            return;
        }
        this.settings.sortDirection = this.settings.sortDirection === "asc" ? "desc" : "asc";
        await this.saveSettings();
    }

    getCustomItemOrder(parentPath: string): string[] {
        return this.settings.customItemOrders[normalizeFolderPath(parentPath)] ?? [];
    }

    async updateCustomItemOrder(parentPath: string, paths: string[]): Promise<void> {
        const normalizedParentPath = normalizeFolderPath(parentPath);
        this.settings.customItemOrders = {
            ...this.settings.customItemOrders,
            [normalizedParentPath]: [...new Set(paths)]
        };
        this.settings.sortField = "custom";
        this.settings.sortDirection = "asc";
        await this.saveSettings();
    }

    /**
     * Keeps path-based custom orders valid when Obsidian renames a file or an
     * entire directory tree outside this view.
     */
    private async handleItemRename(item: TAbstractFile, oldPath: string): Promise<void> {
        if (item instanceof TFile) this.calendarIndex?.update(item, oldPath);
        else if (this.calendarIndex) {
            this.calendarIndex.remove(oldPath, true);
            if (item instanceof TFolder) {
                const stack = [item.children.slice()[Symbol.iterator]()];
                let count = 0;
                while (stack.length) {
                    const child = stack[stack.length - 1].next();
                    if (child.done) { stack.pop(); continue; }
                    if (child.value instanceof TFolder) stack.push(child.value.children.slice()[Symbol.iterator]());
                    else if (child.value instanceof TFile) this.calendarIndex?.update(child.value);
                    if (++count % 256 === 0) await new Promise<void>(resolve => window.setTimeout(resolve, 0));
                }
            }
        }
        const nextOrders: Record<string, string[]> = {};
        const remapPath = (path: string): string => path === oldPath || path.startsWith(`${oldPath}/`)
            ? `${item.path}${path.slice(oldPath.length)}`
            : path;
        Object.entries(this.settings.customItemOrders).forEach(([parentPath, paths]) => {
            nextOrders[remapPath(parentPath)] = paths.map(remapPath);
        });
        this.settings.customItemOrders = nextOrders;
        this.settings.calendarCreatedNotes = Object.fromEntries(Object.entries(this.settings.calendarCreatedNotes)
            .map(([path, date]) => [remapPath(path), date]));
        await this.saveData(this.settings);
        if (this.calendarIndex) this.configureCalendarIndex();
        this.refreshViews();
    }

    async updateNavigationWidth(width: number): Promise<void> {
        this.settings.navigationWidth = clampNavigationWidth(width);
        await this.saveSettings();
    }

    async updateColumnWidth(path: string, width: number): Promise<void> {
        this.settings.columnWidths = {
            ...this.settings.columnWidths,
            [normalizeFolderPath(path)]: clampColumnWidth(
                width,
                this.settings.columnMinWidth,
                this.settings.columnMaxWidth
            )
        };
        await this.saveSettings();
    }

    isHiddenByPattern(path: string): boolean {
        if (path === ROOT_PATH || this.settings.hiddenPatterns.length === 0) {
            return false;
        }
        const candidates = [path];
        let ancestor = path;
        while (ancestor.includes("/")) {
            ancestor = ancestor.slice(0, ancestor.lastIndexOf("/"));
            candidates.push(ancestor);
        }
        return this.settings.hiddenPatterns.some(pattern => {
            let matcher = this.hiddenPatternMatchers.get(pattern);
            if (!matcher) {
                matcher = globPatternToRegExp(pattern);
                this.hiddenPatternMatchers.set(pattern, matcher);
            }
            return candidates.some(candidate => matcher.test(candidate));
        });
    }

    getRootFolders(): TFolder[] {
        const folders = this.app.vault.getRoot().children.filter((child): child is TFolder => child instanceof TFolder);
        const order = new Map(this.settings.rootFolderOrder.map((path, index) => [path, index]));
        return folders.sort((a, b) => {
            const aIndex = order.get(a.path);
            const bIndex = order.get(b.path);
            if (aIndex !== undefined || bIndex !== undefined) {
                return (aIndex ?? Number.MAX_SAFE_INTEGER) - (bIndex ?? Number.MAX_SAFE_INTEGER);
            }
            return compareNames(a, b);
        });
    }

    getNavigationOrder(): string[] {
        const rootPaths = this.getRootFolders().map(folder => folder.path);
        const customPaths = this.settings.customFolders;
        const available = new Set([...rootPaths, ...customPaths]);
        const preferred = this.settings.navigationOrder.length > 0
            ? this.settings.navigationOrder
            : [...this.settings.rootFolderOrder, ...this.settings.customFolders];
        const ordered = preferred.filter((path, index) => available.has(path) && preferred.indexOf(path) === index);
        return [...ordered, ...available].filter((path, index, paths) => paths.indexOf(path) === index);
    }

    async reorderNavigationEntries(paths: string[]): Promise<void> {
        const rootPaths = new Set(this.getRootFolders().map(folder => folder.path));
        const customPaths = new Set(this.settings.customFolders);
        const available = new Set([...rootPaths, ...customPaths]);
        const reordered = [
            ...paths.filter((path, index) => available.has(path) && paths.indexOf(path) === index),
            ...this.getNavigationOrder().filter(path => !paths.includes(path) && available.has(path))
        ];
        this.settings.navigationOrder = reordered;
        this.settings.rootFolderOrder = reordered.filter(path => rootPaths.has(path));
        this.settings.customFolders = reordered.filter(path => customPaths.has(path));
        await this.saveSettings();
    }

    getFolder(path: string): TFolder | null {
        if (path === ROOT_PATH) {
            return this.app.vault.getRoot();
        }
        const folder = this.app.vault.getFolderByPath(path);
        if (folder) {
            return folder;
        }
        const abstractFile = this.app.vault.getAbstractFileByPath(path);
        return abstractFile instanceof TFolder ? abstractFile : null;
    }

    getNavigationEntries(): NavigationEntry[] {
        const rootFolders = this.getRootFolders();
        const hidden = new Set(this.settings.hiddenRootPaths);
        // Root and custom navigation entries are explicit user shortcuts.
        // Advanced Glob rules apply to the file tree, not to this navigation
        // list; visibility here is controlled by the navigation settings.
        const rootEntries: NavigationEntry[] = rootFolders
            .filter(folder => !hidden.has(folder.path))
            .map(folder => ({ path: folder.path, name: folder.name, kind: "root-folder" }));

        const customEntries: NavigationEntry[] = [];
        this.settings.customFolders.forEach(path => {
            const folder = this.getFolder(path);
            if (folder) {
                customEntries.push({
                    path: folder.path,
                    name: this.getCustomFolderDisplayName(folder.path, folder.name),
                    kind: "custom"
                });
            }
        });

        const byPath = new Map<string, NavigationEntry>();
        [...rootEntries, ...customEntries].forEach(entry => byPath.set(entry.path, entry));
        const entries = [...byPath.values()];
        const navigationOrder = new Map(this.getNavigationOrder().map((path, index) => [path, index]));
        entries.sort((a, b) => {
            const orderDifference = (navigationOrder.get(a.path) ?? Number.MAX_SAFE_INTEGER) -
                (navigationOrder.get(b.path) ?? Number.MAX_SAFE_INTEGER);
            return orderDifference || compareNames(a, b);
        });

        return [{ path: ROOT_PATH, name: this.app.vault.getName(), kind: "root" }, ...entries];
    }

    getNavigationSettingsEntries(): NavigationEntry[] {
        const entries = new Map<string, NavigationEntry>();
        this.getRootFolders().forEach(folder => entries.set(folder.path, {
            path: folder.path,
            name: folder.name,
            kind: "root-folder"
        }));
        this.settings.customFolders.forEach(path => {
            const folder = this.getFolder(path);
            const fallbackName = path.split("/").filter(Boolean).pop() ?? path;
            entries.set(path, {
                path,
                name: this.getCustomFolderDisplayName(path, folder?.name ?? fallbackName),
                kind: "custom"
            });
        });
        const order = new Map(this.getNavigationOrder().map((path, index) => [path, index]));
        return [...entries.values()].sort((left, right) => {
            const orderDifference = (order.get(left.path) ?? Number.MAX_SAFE_INTEGER) -
                (order.get(right.path) ?? Number.MAX_SAFE_INTEGER);
            return orderDifference || compareNames(left, right);
        });
    }

    async toggleHiddenRoot(path: string): Promise<void> {
        const hidden = new Set(this.settings.hiddenRootPaths);
        if (hidden.has(path)) {
            hidden.delete(path);
        } else {
            hidden.add(path);
        }
        this.settings.hiddenRootPaths = [...hidden];
        await this.saveSettings();
    }

    isGroupPinned(groupKey: string): boolean {
        return this.settings.pinnedGroups.includes(groupKey);
    }

    async toggleGroupPinned(groupKey: string): Promise<void> {
        if (!groupKey) {
            return;
        }
        const pinned = new Set(this.settings.pinnedGroups);
        if (pinned.has(groupKey)) {
            pinned.delete(groupKey);
        } else {
            pinned.add(groupKey);
        }
        this.settings.pinnedGroups = [...pinned];
        await this.saveSettings();
    }

    async addCustomFolder(input: string): Promise<boolean> {
        const path = normalizeFolderPath(input);
        const folder = this.getFolder(path);
        const isRootFolder = folder ? this.getRootFolders().some(item => item.path === folder.path) : false;
        if (path === ROOT_PATH || !folder || isRootFolder) {
            new Notice(isRootFolder
                ? t("一级目录会自动显示，不需要重复添加为自定义目录。")
                : t("请输入仓库中存在的目录路径。目录层级用 / 分隔。"), 4000);
            return false;
        }
        if (this.settings.customFolders.includes(path)) {
            return false;
        }
        this.settings.customFolders.push(path);
        this.settings.navigationOrder = [...this.getNavigationOrder().filter(item => item !== path), path];
        await this.saveSettings();
        return true;
    }

    getCustomFolderDisplayName(path: string, fallbackName: string): string {
        return this.settings.customFolderNames[path] || fallbackName;
    }

    async updateCustomFolderDisplayName(path: string, value: string): Promise<void> {
        if (!this.settings.customFolders.includes(path)) {
            return;
        }
        const displayName = value.trim();
        const names = { ...this.settings.customFolderNames };
        if (displayName) {
            names[path] = displayName;
        } else {
            delete names[path];
        }
        this.settings.customFolderNames = names;
        await this.saveSettings();
    }

    async removeCustomFolder(path: string): Promise<void> {
        this.settings.customFolders = this.settings.customFolders.filter(item => item !== path);
        this.settings.navigationOrder = this.settings.navigationOrder.filter(item => item !== path);
        const names = { ...this.settings.customFolderNames };
        delete names[path];
        this.settings.customFolderNames = names;
        await this.saveSettings();
    }

    refreshViews(updateSettings = true): void {
        this.views.forEach(view => view.refresh());
        if (updateSettings) this.settingsTab?.updateIfVisible();
    }

    /** Coalesce post-startup filesystem and metadata bursts into one refresh. */
    private scheduleVaultRefresh(): void {
        if (this.vaultRefreshTimer !== null) window.clearTimeout(this.vaultRefreshTimer);
        this.vaultRefreshTimer = window.setTimeout(() => {
            this.vaultRefreshTimer = null;
            // Remove deleted daily-note links once per event batch, not once per
            // file. Otherwise a future unrelated file at the same path could
            // inherit an obsolete calendar association.
            const notes = this.settings.calendarCreatedNotes;
            const retained = Object.fromEntries(Object.entries(notes).filter(([path]) =>
                this.app.vault.getAbstractFileByPath(path) instanceof TFile));
            if (Object.keys(notes).length !== Object.keys(retained).length) {
                this.settings.calendarCreatedNotes = retained;
                void this.saveData(this.settings).catch(error => console.error("Unable to save daily-note associations", error));
            }
            this.refreshViews();
        }, 150);
    }

    removeView(view: FolderColumnNavigatorView): void {
        this.views.delete(view);
    }

    openSettings(): void {
        const settings = (this.app as typeof this.app & {
            setting?: { open: () => void; openTabById: (id: string) => void };
        }).setting;
        settings?.open();
        settings?.openTabById(this.manifest.id);
    }

    private cleanPathList(value: unknown): string[] {
        if (!Array.isArray(value)) {
            return [];
        }
        return [...new Set(value.filter((path): path is string => typeof path === "string").map(normalizeFolderPath))];
    }

    private async activateView(): Promise<void> {
        const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
        if (existing) {
            await this.app.workspace.revealLeaf(existing);
            return;
        }

        const leaf = this.app.workspace.getLeftLeaf(false) ?? this.app.workspace.getLeaf(true);
        await leaf.setViewState({ type: VIEW_TYPE, active: true });
        await this.app.workspace.revealLeaf(leaf);
    }

    private async activateCalendarView(): Promise<void> {
        const existing = this.app.workspace.getLeavesOfType(CALENDAR_VIEW_TYPE)[0];
        if (existing) {
            await this.app.workspace.revealLeaf(existing);
            return;
        }

        const leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getLeaf(true);
        await leaf.setViewState({ type: CALENDAR_VIEW_TYPE, active: true });
        await this.app.workspace.revealLeaf(leaf);
    }
}

class FolderColumnNavigatorView extends ItemView {
    private readonly plugin: FolderColumnNavigatorPlugin;
    private navigationBasePath = ROOT_PATH;
    private columnPaths: string[] = [ROOT_PATH];
    private selectedFilePath: string | null = null;
    private activeColumnIndex = 0;
    private topRootFolderPane!: HTMLElement;
    private shellEl!: HTMLElement;
    private calendarPane!: HTMLElement;
    private calendarContentEl!: HTMLElement;
    private calendarGridEl!: HTMLElement;
    private calendarWeekNumbersEl!: HTMLElement;
    private calendarHostEl!: HTMLElement;
    private calendarToolbarTitle!: HTMLButtonElement;
    private calendarMonthModeButton!: HTMLButtonElement;
    private calendarWeekModeButton!: HTMLButtonElement;
    private calendarYearModeButton!: HTMLButtonElement;
    private calendarYearPickerEl!: HTMLElement;
    private calendarToggleButton!: HTMLButtonElement;
    private calendar: Calendar | null = null;
    private calendarExpanded = false;
    private calendarDisplayMode: CalendarDisplayMode = "month";
    private calendarDateMatches = new Map<string, TFile[]>();
    private calendarMatchKey = "";
    private calendarMatchRequest = 0;
    private calendarMatching = false;
    private calendarMatchError = "";
    private calendarVirtualList: CalendarVirtualList<TFile> | null = null;
    private calendarResultsEl: HTMLElement | null = null;
    private calendarSelectedDateKey: string | null = null;
    private calendarResizeObserver: ResizeObserver | null = null;
    private calendarResizeFrame: number | null = null;
    /** Watch the available width, not the height produced by FullCalendar itself. */
    private calendarMeasuredWidth = 0;
    private viewHostEl: HTMLElement | null = null;
    private viewContentEl: HTMLElement | null = null;
    private navigationEl!: HTMLElement;
    private columnsEl!: HTMLElement;
    private breadcrumbEl!: HTMLElement;
    private sideNavigationFilterButton!: HTMLButtonElement;
    private topNavigationFilterButton: HTMLButtonElement | null = null;
    private sortSelect!: HTMLSelectElement;
    private sortDirectionButton!: HTMLButtonElement;
    private rootFolderGrid: HTMLElement | null = null;
    private rootFolderExpandButton: HTMLButtonElement | null = null;
    private rootFoldersExpanded = false;
    private rootFolderResizeObserver: ResizeObserver | null = null;
    private draggedNavigationPath: string | null = null;
    private draggedItemPaths: string[] = [];
    private dragHoverTargetPath: string | null = null;
    private dragExpandedTargetPath: string | null = null;
    private dragExpandTimer: number | null = null;
    private isResizing = false;
    private resizePointerId: number | null = null;
    private resizeWidth = DEFAULT_NAVIGATION_WIDTH;
    private columnResize: { path: string; pointerId: number; startX: number; startWidth: number } | null = null;
    private filterState: FilterState | null = null;
    private readonly columnWidths = new Map<string, number>();
    private readonly columnPreferredWidths = new Map<string, number>();
    private readonly verticalTreeExpandedPaths = new Set<string>();
    private readonly expandedArchiveGroups = new Set<string>();
    /** Selection is always constrained to direct siblings under one directory. */
    private readonly selectedItemPaths = new Set<string>();
    private selectionParentPath: string | null = null;
    private selectionAnchorPath: string | null = null;
    private verticalTreeWasEnabled = false;
    private lastFocusedRow: { area: "navigation" | "column"; path: string; columnIndex?: number; kind?: string } | null = null;
    private readonly childColumnSelections = new Map<string, { childPath: string; itemPath: string; kind?: string }>();
    private readonly navigationPositions = new Map<string, NavigationPosition>();
    private readonly keydownHandler = (event: KeyboardEvent): void => this.handleKeyDown(event);
    private readonly focusinHandler = (event: FocusEvent): void => this.handleFocusIn(event);
    private readonly pointerdownHandler = (event: PointerEvent): void => this.handlePointerDown(event);
    private readonly clickHandler = (event: MouseEvent): void => this.handleBlankClick(event);
    private contextMenu: Menu | null = null;
    private contextMenuEl: HTMLElement | null = null;
    private contextMenuExistingElements = new Set<HTMLElement>();
    private contextMenuOrigin: HTMLElement | null = null;
    private contextMenuFilter = "";
    private contextMenuFilterEl: HTMLElement | null = null;
    private contextMenuActiveIndex = 0;
    private readonly hoverParent: { hoverPopover: HoverPopover | null } = { hoverPopover: null };
    private hoverPopover: HoverPopover | null = null;
    private hoverPreviewTimer: number | null = null;
    private hoverPreviewFallbackTimer: number | null = null;
    private hoverPreviewCloseTimer: number | null = null;
    private hoverPreviewToken = 0;
    /** File represented by the active native/fallback preview, including loading. */
    private hoverPreviewFilePath: string | null = null;

    constructor(
        leaf: WorkspaceLeaf,
        plugin: FolderColumnNavigatorPlugin,
        private readonly isStandaloneCalendar = false
    ) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return this.isStandaloneCalendar ? CALENDAR_VIEW_TYPE : VIEW_TYPE;
    }

    getDisplayText(): string {
        return this.isStandaloneCalendar ? t("目录文件日历") : t("目录文件列表");
    }

    getIcon(): string {
        return this.isStandaloneCalendar ? "calendar-days" : "folder-tree";
    }

    async onOpen(): Promise<void> {
        this.containerEl.empty();
        this.containerEl.addClass("folder-column-navigator-view");
        this.containerEl.dataset.fcnLanguage = interfaceLanguage();
        this.viewContentEl = this.containerEl.closest<HTMLElement>(".view-content") ?? this.containerEl;
        this.viewContentEl.addClass("fcn-view-content-reset");
        this.viewHostEl = this.containerEl.closest<HTMLElement>(".workspace-leaf-content");
        this.viewHostEl?.addClass("fcn-calendar-view-host");
        this.containerEl.tabIndex = 0;
        this.resizeWidth = this.plugin.settings.navigationWidth;

        const layout = this.containerEl.createDiv("fcn-layout");
        if (this.isStandaloneCalendar) {
            layout.addClass("fcn-calendar-standalone-layout");
            this.calendarExpanded = true;
            this.createCalendarPane(layout);
            this.refresh();
            return;
        }
        this.topRootFolderPane = layout.createDiv("fcn-top-root-folder-pane");
        // Both root-navigation layouts list directories under the vault root;
        // their background must not inherit the last selected child directory.
        this.enableDirectoryContextMenu(this.topRootFolderPane, this.plugin.app.vault.getRoot());
        this.shellEl = layout.createDiv("fcn-shell");
        this.applyNavigationWidth(this.resizeWidth);

        const navigationPane = this.shellEl.createDiv("fcn-navigation-pane");
        this.enableDirectoryContextMenu(navigationPane, this.plugin.app.vault.getRoot());
        const navigationHeader = navigationPane.createDiv("fcn-pane-header");
        const navigationActions = navigationHeader.createDiv("fcn-pane-actions");
        this.sideNavigationFilterButton = this.createNavigationFilterButton(navigationActions);
        this.createLocateButton(navigationActions);
        this.createSettingsButton(navigationActions);
        this.navigationEl = navigationPane.createDiv("fcn-navigation-list");

        const divider = this.shellEl.createDiv("fcn-resize-divider");
        divider.setAttribute("role", "separator");
        divider.setAttribute("aria-label", t("调整目录列宽度"));
        divider.addEventListener("pointerdown", event => this.startResize(event));

        const contentPane = this.shellEl.createDiv("fcn-content-pane");
        const listHeader = contentPane.createDiv("fcn-list-header");
        const titleGroup = listHeader.createDiv("fcn-title-group");
        this.breadcrumbEl = titleGroup.createDiv("fcn-breadcrumb");
        const headerActions = listHeader.createDiv("fcn-list-header-actions");
        const sortControls = headerActions.createDiv("fcn-sort-controls");
        this.sortSelect = sortControls.createEl("select", {
            cls: "fcn-sort-select",
            attr: { "aria-label": t("文件列表排序字段") }
        });
        [
            ["name", t("名称")],
            ["modified", t("修改日期")],
            ["created", t("创建日期")],
            ["custom", t("自定义排序")]
        ].forEach(([value, label]) => {
            this.sortSelect.createEl("option", { value, text: label });
        });
        this.sortSelect.value = this.plugin.settings.sortField;
        this.sortSelect.addEventListener("change", () => {
            void this.plugin.updateSort(this.sortSelect.value as SortField);
        });
        this.sortDirectionButton = sortControls.createEl("button", {
            cls: "fcn-sort-direction clickable-icon",
            attr: { "aria-label": t("切换排序方向") }
        });
        this.sortDirectionButton.addEventListener("click", () => void this.plugin.toggleSortDirection());
        this.columnsEl = contentPane.createDiv("fcn-columns");
        // Use the stable column container: selecting a row rebuilds its column.
        // Consume the second click so a double-click does not toggle a folder twice.
        this.columnsEl.addEventListener("click", event => {
            if (event.detail !== 2) return;
            const target = event.targetNode?.instanceOf(HTMLElement) ? event.targetNode : null;
            if (!target || target.closest("button, input, select, .fcn-column-resize-divider")) return;
            const column = target.closest<HTMLElement>(".fcn-column");
            if (!column) return;
            event.preventDefault();
            event.stopPropagation();
            this.revealColumnHorizontally(column);
        }, true);

        this.createCalendarPane(layout);

        this.containerEl.addEventListener("keydown", this.keydownHandler);
        this.containerEl.addEventListener("focusin", this.focusinHandler);
        this.containerEl.addEventListener("pointerdown", this.pointerdownHandler);
        this.containerEl.addEventListener("click", this.clickHandler);
        this.rootFolderResizeObserver = new ResizeObserver(() => this.updateRootFolderOverflow());
        this.refresh();
    }

    async onClose(): Promise<void> {
        this.calendarMatchRequest++;
        this.calendarVirtualList?.dispose(); this.calendarVirtualList = null;
        this.containerEl.removeEventListener("keydown", this.keydownHandler);
        this.containerEl.removeEventListener("focusin", this.focusinHandler);
        this.containerEl.removeEventListener("pointerdown", this.pointerdownHandler);
        this.containerEl.removeEventListener("click", this.clickHandler);
        this.stopResize();
        this.stopColumnResize();
        this.clearItemDragState();
        this.closeContextMenu(false);
        this.closeHoverPreview();
        this.calendar?.destroy();
        this.calendar = null;
        this.calendarResizeObserver?.disconnect();
        this.calendarResizeObserver = null;
        if (this.calendarResizeFrame !== null) {
            window.cancelAnimationFrame(this.calendarResizeFrame);
            this.calendarResizeFrame = null;
        }
        this.rootFolderResizeObserver?.disconnect();
        this.rootFolderResizeObserver = null;
        this.viewContentEl?.removeClass("fcn-view-content-reset");
        this.viewContentEl = null;
        this.viewHostEl?.removeClass("fcn-calendar-view-host");
        this.viewHostEl = null;
        this.plugin.removeView(this);
        this.containerEl.empty();
    }

    getState(): Record<string, unknown> {
        return {
            navigationBasePath: this.navigationBasePath,
            columnPaths: this.columnPaths,
            verticalTreeExpandedPaths: [...this.verticalTreeExpandedPaths]
        };
    }

    async setState(state: unknown, result: ViewStateResult): Promise<void> {
        if (typeof state === "object" && state !== null) {
            const next = state as {
                navigationBasePath?: unknown;
                columnPaths?: unknown;
                selectedPath?: unknown;
                verticalTreeExpandedPaths?: unknown;
            };
            const basePath = typeof next.navigationBasePath === "string"
                ? next.navigationBasePath
                : typeof next.selectedPath === "string" ? next.selectedPath : ROOT_PATH;
            const paths = Array.isArray(next.columnPaths)
                ? next.columnPaths.filter((path): path is string => typeof path === "string")
                : [basePath];
            this.setColumnState(basePath, paths);
            this.verticalTreeExpandedPaths.clear();
            if (Array.isArray(next.verticalTreeExpandedPaths)) {
                next.verticalTreeExpandedPaths
                    .filter((path): path is string => typeof path === "string")
                    .filter(path => Boolean(this.plugin.getFolder(path)))
                    .forEach(path => this.verticalTreeExpandedPaths.add(path));
            }
            this.syncVerticalTreeExpansionFromColumnPaths();
        }
        await super.setState(state, result);
        this.refresh();
    }

    refresh(): void {
        this.containerEl.toggleClass("fcn-hide-item-separators", !this.plugin.settings.showItemSeparators);
        if (!this.plugin.settings.enableHoverPreview) {
            this.closeHoverPreview();
        }
        if (this.isStandaloneCalendar) {
            this.updateCalendarPane();
            this.ensureCalendar();
            this.refreshCalendarDateMatches();
            return;
        }
        if (!this.navigationEl || !this.columnsEl) {
            return;
        }
        this.containerEl.setCssProps({
            "--fcn-root-folder-font-size": `${this.plugin.settings.rootFolderFontSize}px`,
            "--fcn-file-name-font-size": `${this.plugin.settings.fileNameFontSize}px`,
            "--fcn-item-name-max-lines": String(this.plugin.settings.wrapItemNameMaxLines)
        });
        this.containerEl.toggleClass("fcn-wrap-item-names", this.plugin.settings.wrapItemNames);
        this.updateCalendarPane();
        this.repairColumnState();
        if (this.plugin.settings.verticalTreeEnabled && !this.verticalTreeWasEnabled) {
            this.syncVerticalTreeExpansionFromColumnPaths();
        }
        this.verticalTreeWasEnabled = this.plugin.settings.verticalTreeEnabled;
        this.shellEl.toggleClass("fcn-root-top-mode", this.plugin.settings.showRootFoldersAtTop);
        this.topRootFolderPane.toggleClass("is-visible", this.plugin.settings.showRootFoldersAtTop);
        this.renderNavigation();
        this.renderHeader();
        this.renderColumns();
        this.refreshCalendarDateMatches();
    }

    private createCalendarPane(layout: HTMLElement): void {
        this.calendarPane = layout.createDiv("fcn-calendar-pane");
        const header = this.calendarPane.createDiv("fcn-calendar-header");
        this.calendarToggleButton = header.createEl("button", {
            cls: "fcn-calendar-toggle",
            attr: { type: "button", "aria-expanded": "false" }
        });
        const icon = this.calendarToggleButton.createSpan("fcn-calendar-toggle-icon");
        setIcon(icon, "calendar-days");
        this.calendarToggleButton.createSpan({ text: t("日历"), cls: "fcn-calendar-toggle-label" });
        const chevron = this.calendarToggleButton.createSpan("fcn-calendar-toggle-chevron");
        setIcon(chevron, "chevron-up");
        this.calendarToggleButton.addEventListener("click", () => this.toggleCalendar());
        this.calendarContentEl = this.calendarPane.createDiv("fcn-calendar-content");
        const toolbar = this.calendarContentEl.createDiv("fcn-calendar-toolbar");
        const previousButton = this.createCalendarToolbarButton(toolbar, "chevron-left", t("上一月"));
        previousButton.addEventListener("click", () => this.navigateCalendar(-1));
        this.calendarToolbarTitle = toolbar.createEl("button", {
            cls: "fcn-calendar-title",
            attr: { type: "button", "aria-label": t("切换月视图和年视图") }
        });
        this.calendarToolbarTitle.addEventListener("click", () => this.setCalendarDisplayMode(
            this.calendarDisplayMode === "month" ? "year" : "month"
        ));
        const nextButton = this.createCalendarToolbarButton(toolbar, "chevron-right", t("下一月"));
        nextButton.addEventListener("click", () => this.navigateCalendar(1));
        const spacer = toolbar.createSpan("fcn-calendar-toolbar-spacer");
        spacer.setAttribute("aria-hidden", "true");
        const modeSwitcher = toolbar.createDiv("fcn-calendar-mode-switcher");
        this.calendarMonthModeButton = modeSwitcher.createEl("button", {
            cls: "fcn-calendar-mode-button",
            text: t("月"),
            attr: { type: "button", "aria-label": t("显示月视图") }
        });
        this.calendarMonthModeButton.addEventListener("click", () => this.setCalendarDisplayMode("month"));
        this.calendarWeekModeButton = modeSwitcher.createEl("button", {
            cls: "fcn-calendar-mode-button",
            text: t("周"),
            attr: { type: "button", "aria-label": t("显示周视图") }
        });
        this.calendarWeekModeButton.addEventListener("click", () => this.setCalendarDisplayMode("week"));
        this.calendarYearModeButton = modeSwitcher.createEl("button", {
            cls: "fcn-calendar-mode-button",
            text: t("年"),
            attr: { type: "button", "aria-label": t("显示年选择") }
        });
        this.calendarYearModeButton.addEventListener("click", () => this.setCalendarDisplayMode("year"));
        const todayButton = this.createCalendarToolbarButton(toolbar, "crosshair", t("回到今天"));
        todayButton.addEventListener("click", () => this.goToCalendarToday());
        this.calendarGridEl = this.calendarContentEl.createDiv("fcn-calendar-grid");
        this.calendarWeekNumbersEl = this.calendarGridEl.createDiv("fcn-calendar-week-numbers");
        this.calendarHostEl = this.calendarGridEl.createDiv("fcn-calendar-host");
        this.calendarYearPickerEl = this.calendarContentEl.createDiv("fcn-calendar-year-picker");
        this.calendarResultsEl = this.calendarContentEl.createDiv("fcn-calendar-results");
        this.calendarPane.addEventListener("keydown", event => event.stopPropagation());
        this.calendarPane.addEventListener("pointerdown", event => event.stopPropagation());
        this.calendarPane.addEventListener("click", event => event.stopPropagation());
        this.calendarResizeObserver = new ResizeObserver(() => this.handleCalendarResize());
        this.calendarResizeObserver.observe(this.calendarPane);
        this.updateCalendarPane();
        this.updateCalendarDisplayMode();
    }

    private createCalendarToolbarButton(parent: HTMLElement, iconName: string, label: string): HTMLButtonElement {
        const button = parent.createEl("button", {
            cls: "fcn-calendar-toolbar-button clickable-icon",
            attr: { type: "button", "aria-label": label, title: label }
        });
        setIcon(button, iconName);
        return button;
    }

    private toggleCalendar(): void {
        this.calendarExpanded = !this.calendarExpanded;
        this.updateCalendarPane();
        if (!this.calendarExpanded) {
            return;
        }
        this.ensureCalendar();
        this.handleCalendarResize(true);
    }

    private updateCalendarPane(): void {
        const shouldShowBottomCalendar = this.isStandaloneCalendar || this.plugin.settings.showCalendarAtBottom;
        this.calendarPane.toggleClass("is-expanded", this.calendarExpanded);
        this.calendarPane.toggleClass("is-standalone", this.isStandaloneCalendar);
        this.calendarPane.toggleClass("is-hidden-by-presentation", !shouldShowBottomCalendar);
        this.calendarToggleButton.setAttribute("aria-expanded", String(this.calendarExpanded));
        this.calendarToggleButton.setAttribute("aria-label", this.calendarExpanded ? t("收起日历") : t("展开日历"));
        const chevron = this.calendarToggleButton.querySelector<HTMLElement>(".fcn-calendar-toggle-chevron");
        if (chevron) {
            setIcon(chevron, this.calendarExpanded ? "chevron-down" : "chevron-up");
        }
        this.handleCalendarResize();
    }

    private handleCalendarResize(force = false): void {
        if (!this.calendar || !this.calendarExpanded || this.calendarDisplayMode === "year" ||
            !this.calendarHostEl.getClientRects().length) {
            return;
        }
        const width = Math.round(this.calendarHostEl.getBoundingClientRect().width);
        if (width <= 0 || (!force && width === this.calendarMeasuredWidth)) return;
        this.calendarMeasuredWidth = width;
        if (this.calendarResizeFrame !== null) return;
        this.calendarResizeFrame = window.requestAnimationFrame(() => {
            this.calendarResizeFrame = null;
            if (!this.calendarHostEl.getClientRects().length || this.calendarDisplayMode === "year") return;
            this.calendar?.updateSize();
            this.refreshCalendarDateMatches();
        });
    }

    private ensureCalendar(): void {
        if (this.calendar) {
            return;
        }
        this.calendar = new Calendar(this.calendarHostEl, {
            plugins: [dayGridPlugin, interactionPlugin],
            initialView: "dayGridMonth",
            initialDate: new Date(),
            locale: interfaceLanguage() === "zh" ? zhCnLocale : "en",
            firstDay: 1,
            weekNumbers: false,
            dayCellContent: info => String(info.date.getDate()),
            dayHeaderContent: info => calendarWeekday(info.date),
            headerToolbar: false,
            // Month padding must not leak into week mode: FullCalendar otherwise
            // extends a seven-day view to additional week rows with hidden dates.
            views: {
                dayGridMonth: { fixedWeekCount: true, showNonCurrentDates: false },
                dayGridWeek: { fixedWeekCount: false, showNonCurrentDates: true }
            },
            height: "auto",
            dateClick: info => this.openCalendarDate(info.date, info.jsEvent.metaKey || info.jsEvent.ctrlKey),
            datesSet: () => this.refreshCalendarDateMatches()
        });
        this.calendar.render();
        // Initial render's datesSet already calculates the visible matches.
        this.handleCalendarResize(true);
    }

    private navigateCalendar(offset: number): void {
        const currentDate = this.calendar?.getDate() ?? new Date();
        const nextDate = new Date(currentDate);
        if (this.calendarDisplayMode === "year") {
            nextDate.setFullYear(nextDate.getFullYear() + offset);
        } else if (this.calendarDisplayMode === "week") {
            nextDate.setDate(nextDate.getDate() + offset * 7);
        } else {
            nextDate.setMonth(nextDate.getMonth() + offset);
        }
        this.calendar?.gotoDate(nextDate);
    }

    private goToCalendarToday(): void {
        this.calendar?.gotoDate(new Date());
        this.setCalendarDisplayMode("month");
    }

    private setCalendarDisplayMode(mode: CalendarDisplayMode): void {
        if (this.calendarDisplayMode === mode) {
            return;
        }
        this.calendarDisplayMode = mode;
        // Reveal the host before changing views so width measurement cannot
        // happen while the year picker still has the grid at display:none.
        this.updateCalendarDisplayMode();
        if (mode !== "year") {
            this.calendar?.changeView(mode === "week" ? "dayGridWeek" : "dayGridMonth");
        }
        if (mode === "year") this.refreshCalendarDateMatches();
        this.handleCalendarResize(true);
    }

    private updateCalendarDisplayMode(): void {
        const isYearMode = this.calendarDisplayMode === "year";
        this.calendarGridEl?.toggleClass("is-hidden", isYearMode);
        this.calendarGridEl?.toggleClass("is-week-view", this.calendarDisplayMode === "week");
        this.calendarYearPickerEl?.toggleClass("is-hidden", !isYearMode);
        this.calendarMonthModeButton?.toggleClass("is-active", this.calendarDisplayMode === "month");
        this.calendarWeekModeButton?.toggleClass("is-active", this.calendarDisplayMode === "week");
        this.calendarYearModeButton?.toggleClass("is-active", isYearMode);
        this.renderCalendarToolbar();
        if (isYearMode) {
            this.renderCalendarYearPicker();
        }
    }

    private renderCalendarToolbar(): void {
        if (!this.calendarToolbarTitle) {
            return;
        }
        const date = this.calendar?.getDate() ?? new Date();
        this.calendarToolbarTitle.setText(this.calendarDisplayMode === "year"
            ? t("{0} 年", [date.getFullYear()])
            : this.calendarDisplayMode === "week"
                ? t("{0} 年第 {1} 周", [date.getFullYear(), this.getIsoWeekNumber(date)])
            : calendarMonth(date, true));
    }

    private renderCalendarYearPicker(): void {
        if (!this.calendarYearPickerEl) {
            return;
        }
        this.calendarYearPickerEl.empty();
        const date = this.calendar?.getDate() ?? new Date();
        const year = date.getFullYear();
        const currentMonth = date.getMonth();
        for (let month = 0; month < 12; month += 1) {
            const monthButton = this.calendarYearPickerEl.createEl("button", {
                cls: "fcn-calendar-year-month",
                text: calendarMonth(new Date(year, month, 1)),
                attr: { type: "button", "aria-label": t("查看 {0} 年 {1} 月", [year, month + 1]) }
            });
            const hasMatches = [...this.calendarDateMatches.keys()].some(key => key.startsWith(
                `${year}-${String(month + 1).padStart(2, "0")}`
            ));
            monthButton.toggleClass("has-matches", hasMatches);
            monthButton.toggleClass("is-current", month === currentMonth);
            monthButton.addEventListener("click", () => {
                this.calendar?.gotoDate(new Date(year, month, 1));
                this.setCalendarDisplayMode("month");
            });
        }
    }

    private createCalendarNote(date: Date): void {
        if (!this.plugin.settings.dailyNote.enabled) return;
        new CreateDailyNoteModal(this.plugin.app, this.plugin.settings.dailyNote, date, async file => {
            this.plugin.settings.calendarCreatedNotes[file.path] = formatCalendarDate(date);
            this.calendarSelectedDateKey = formatCalendarDate(date);
            await this.plugin.saveSettings();
            await this.plugin.app.workspace.getLeaf(false).openFile(file, { active: true });
        }, date => this.plugin.holidays.lastWorkdayOfWeek(date)).open();
    }

    private openCalendarDate(date: Date, create = false): void {
        if (this.calendarMatching || this.calendarMatchError) return;
        const files = this.calendarDateMatches.get(formatCalendarDate(date)) ?? [];
        this.calendarSelectedDateKey = formatCalendarDate(date);
        this.updateCalendarDateCells();
        this.renderCalendarMatchedFiles();
        if (this.plugin.settings.dailyNote.enabled && (create || files.length === 0)) {
            this.createCalendarNote(date);
            return;
        }
        if (files.length === 0) {
            return;
        }
        if (this.isStandaloneCalendar) {
            this.calendarSelectedDateKey = formatCalendarDate(date);
            this.updateCalendarDateCells();
            this.renderCalendarMatchedFiles();
            if (files.length === 1 && this.plugin.settings.calendarOpenSingleMatch) {
                void this.openFile(files[0]);
            }
            return;
        }
        if (files.length === 1 && this.plugin.settings.calendarOpenSingleMatch) {
            void this.openCalendarMatchedFile(files[0]);
            return;
        }
        new DateMatchedFilesModal(this.plugin.app, date, files, file => this.openCalendarMatchedFile(file),
            this.plugin.settings.dailyNote.enabled ? () => this.createCalendarNote(date) : undefined).open();
    }

    private async openCalendarMatchedFile(file: TFile): Promise<void> {
        const matchingEntries = this.plugin.getNavigationEntries()
            .filter(entry => entry.path === ROOT_PATH || file.path.startsWith(`${entry.path}/`))
            .sort((left, right) => right.path.length - left.path.length);
        const basePath = matchingEntries[0]?.path ?? ROOT_PATH;
        this.navigationBasePath = basePath;
        this.columnPaths = this.buildFolderChain(basePath, file.parent?.path ?? ROOT_PATH);
        this.activeColumnIndex = this.columnPaths.length - 1;
        this.selectedFilePath = file.path;
        this.filterState = null;
        this.refresh();
        await this.openFile(file);
    }

    private refreshCalendarDateMatches(): void {
        if (!this.calendar || !this.calendarExpanded || this.calendarHostEl?.getClientRects().length === 0 ||
            (!this.isStandaloneCalendar && !this.plugin.settings.showCalendarAtBottom)) {
            return;
        }
        const date = this.calendar.getDate();
        const start = this.calendarDisplayMode === "year"
            ? new Date(date.getFullYear(), 0, 1)
            : this.calendarDisplayMode === "week"
                ? this.getCalendarWeekStart(date)
                : new Date(date.getFullYear(), date.getMonth(), 1);
        const end = this.calendarDisplayMode === "year"
            ? new Date(date.getFullYear() + 1, 0, 1)
            : this.calendarDisplayMode === "week"
                ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)
                : new Date(date.getFullYear(), date.getMonth() + 1, 1);
        const index = this.plugin.getCalendarIndex();
        const key = `${formatCalendarDate(start)}/${formatCalendarDate(end)}/${index.version}`;
        if (key === this.calendarMatchKey) {
            if (!this.calendarMatching) { this.updateCalendarDateCells(); this.renderCalendarMatchedFiles(); }
            return;
        }
        this.calendarMatchKey = key;
        const request = ++this.calendarMatchRequest;
        this.calendarMatching = true; this.calendarMatchError = "";
        this.updateCalendarDateCells();
        void this.plugin.queryCalendarDates(formatCalendarDate(start), formatCalendarDate(end)).then(matches => {
            if (request !== this.calendarMatchRequest || !this.calendar) return;
            this.calendarDateMatches = matches;
            this.calendarMatching = false;
            this.finishCalendarDateMatches();
        }).catch((error: unknown) => {
            if (request !== this.calendarMatchRequest || !this.calendar) return;
            console.error("Folder Column Navigator: calendar index failed", error);
            this.calendarMatching = false; this.calendarMatchKey = "";
            this.calendarMatchError = t("日历索引失败，请切换月份重试。");
            this.updateCalendarDateCells();
        });
    }

    private finishCalendarDateMatches(): void {
        if (this.isStandaloneCalendar && !this.calendarSelectedDateKey) {
            const todayKey = formatCalendarDate(new Date());
            if (this.calendarDateMatches.has(todayKey) || this.plugin.settings.dailyNote.enabled) {
                this.calendarSelectedDateKey = todayKey;
            }
        }
        if (!this.plugin.settings.dailyNote.enabled && this.calendarSelectedDateKey && !this.calendarDateMatches.has(this.calendarSelectedDateKey)) {
            this.calendarSelectedDateKey = null;
        }
        this.updateCalendarDateCells();
        window.requestAnimationFrame(() => this.updateCalendarDateCells());
        this.renderCalendarWeekNumbers();
        this.renderCalendarToolbar();
        if (this.calendarDisplayMode === "year") {
            this.renderCalendarYearPicker();
        }
        this.renderCalendarMatchedFiles();
    }


    private updateCalendarDateCells(): void {
        if (!this.calendarHostEl) {
            return;
        }
        const busy = this.calendarMatching || Boolean(this.calendarMatchError);
        this.calendarHostEl.setAttribute("aria-busy", String(this.calendarMatching));
        let progress = this.calendarGridEl?.parentElement?.querySelector<HTMLElement>(".fcn-calendar-index-status");
        if (!progress && this.calendarGridEl?.parentElement) {
            progress = this.calendarGridEl.parentElement.createDiv({ cls: "fcn-calendar-index-status", attr: { role: "status", "aria-live": "polite" } });
            this.calendarGridEl.before(progress);
        }
        const progressText = this.calendarMatchError || (this.calendarMatching ? t("正在更新日期索引…") : "");
        if (progress && progress.textContent !== progressText) progress.setText(progressText);
        const showHolidays = this.plugin.settings.calendarShowHolidays;
        this.calendarHostEl.toggleClass("fcn-calendar-with-holidays", showHolidays);
        this.calendarGridEl?.toggleClass("fcn-calendar-holiday-grid", showHolidays);
        let status = this.calendarGridEl?.parentElement?.querySelector<HTMLElement>(".fcn-holiday-status");
        if (!status && this.calendarGridEl?.parentElement) {
            status = this.calendarGridEl.parentElement.createDiv("fcn-holiday-status");
            this.calendarGridEl.before(status);
        }
        const year = (this.calendar?.getDate() ?? new Date()).getFullYear();
        const statusText = showHolidays && !this.plugin.holidays.availableYears.includes(year)
            ? t("{0} 年节假日数据尚未收录，可在日历设置中联网更新。", [year]) : "";
        if (status && status.textContent !== statusText) status.setText(statusText);
        this.calendarHostEl.querySelectorAll<HTMLElement>(".fc-daygrid-day[data-date]").forEach(cell => {
            const dateKey = cell.dataset.date ?? "";
            const holiday = showHolidays ? this.plugin.holidays.getCalendarDay(dateKey) : undefined;
            cell.toggleClass("fcn-holiday-rest", Boolean(holiday?.isOffDay));
            cell.toggleClass("fcn-holiday-work", Boolean(holiday && !holiday.isOffDay));
            const frame = cell.querySelector<HTMLElement>(".fc-daygrid-day-frame");
            const marker = cell.querySelector<HTMLElement>(".fcn-holiday-marker");
            const name = cell.querySelector<HTMLElement>(".fcn-holiday-name");
            if (holiday && frame && !cell.classList.contains("fc-day-other")) {
                // Preserve nodes across resize/selection refreshes; rebuilding
                // annotations needlessly dirties layout and can amplify observers.
                const markerText = holiday.isOffDay ? t("休") : t("班");
                if (!marker) frame.createSpan({ cls: "fcn-holiday-marker", text: markerText, attr: { "aria-hidden": "true" } });
                else if (marker.textContent !== markerText) marker.setText(markerText);
                if (holiday.isWeekend) name?.remove();
                else if (!name) frame.createSpan({ cls: "fcn-holiday-name", text: t(holiday.name), attr: { "aria-hidden": "true" } });
                else if (name.textContent !== t(holiday.name)) name.setText(t(holiday.name));
            } else {
                marker?.remove(); name?.remove();
            }
            const matchCount = this.calendarDateMatches.get(dateKey)?.length ?? 0;
            const hasMatches = matchCount > 0;
            cell.toggleClass("fcn-calendar-date-available", hasMatches);
            cell.toggleClass("fcn-calendar-date-single", matchCount === 1);
            cell.toggleClass("fcn-calendar-date-multiple", matchCount > 1);
            cell.toggleClass("fcn-calendar-date-selected", dateKey === this.calendarSelectedDateKey);
            cell.toggleClass("fcn-calendar-date-unavailable", !hasMatches && !this.plugin.settings.dailyNote.enabled);
            cell.toggleClass("fcn-calendar-date-creatable", !hasMatches && this.plugin.settings.dailyNote.enabled);
            cell.dataset.fcnMatchCount = hasMatches ? String(matchCount) : "";
            cell.setAttribute("aria-disabled", String(busy || (!hasMatches && !this.plugin.settings.dailyNote.enabled)));
            if (dateKey === this.calendarSelectedDateKey) {
                cell.setAttribute("aria-current", "date");
            } else {
                cell.removeAttribute("aria-current");
            }
            cell.setAttribute("title", hasMatches ? t("匹配 {0} 个文件{1}", [matchCount, this.plugin.settings.dailyNote.enabled ? t("（Cmd/Ctrl + 点击创建）") : ""]) :
                this.plugin.settings.dailyNote.enabled ? t("点击创建每日笔记") : t("没有匹配文件"));
            const dayNumber = cell.querySelector<HTMLElement>(".fc-daygrid-day-number");
            dayNumber?.setAttribute(
                "aria-label",
                hasMatches ? t("{0}，匹配 {1} 个文件", [dateKey, matchCount]) :
                    t("{0}，{1}", [dateKey, this.plugin.settings.dailyNote.enabled ? t("点击创建每日笔记") : t("没有匹配文件")])
            );
            if (dayNumber) {
                dayNumber.dataset.fcnMatchCount = hasMatches ? String(matchCount) : "";
            }
            if (holiday) {
                const description = holiday.isWeekend
                    ? t("周末 · {0}", [holiday.unknownSchedule ? t("该年调休数据未收录，仅按周末标记") : t("休息")])
                    : t("{0} · {1}", [t(holiday.name), holiday.isOffDay ? t("放假") : t("调休上班")]);
                cell.setAttribute("title", t("{0}；{1}", [description, cell.getAttribute("title") ?? ""]));
                dayNumber?.setAttribute("aria-label", t("{0}，{1}", [dayNumber.getAttribute("aria-label") ?? dateKey, description]));
            }
        });
    }

    /** Update only the creation affordance, not the (potentially huge) result list. */
    refreshDailyNoteCreationUi(): void {
        this.updateCalendarDateCells();
        this.updateCalendarCreateAction();
    }

    private updateCalendarCreateAction(): void {
        const list = this.calendarResultsEl?.querySelector<HTMLElement>(".fcn-calendar-results-list");
        if (!list) return;
        const existing = list.querySelector<HTMLElement>(".fcn-calendar-create-note");
        if (!this.plugin.settings.dailyNote.enabled || !this.calendarSelectedDateKey) {
            existing?.remove();
            return;
        }
        if (existing) return;
        const create = list.createEl("button", { text: t("+ 创建每日笔记"), cls: "fcn-file-item fcn-calendar-results-item fcn-calendar-create-note" });
        list.prepend(create);
        create.addEventListener("click", () => {
            const key = this.calendarSelectedDateKey;
            if (!key) return;
            const [year, month, day] = key.split("-").map(Number);
            this.createCalendarNote(new Date(year, month - 1, day));
        });
    }

    private renderCalendarMatchedFiles(): void {
        if (!this.calendarResultsEl) {
            return;
        }
        const previous = this.calendarResultsEl.querySelector<HTMLElement>(".fcn-calendar-results-list");
        const scrollTop = previous?.dataset.date === this.calendarSelectedDateKey ? previous.scrollTop : 0;
        this.calendarVirtualList?.dispose(); this.calendarVirtualList = null;
        this.calendarResultsEl.empty();
        this.calendarResultsEl.toggleClass("is-visible", this.isStandaloneCalendar && Boolean(this.calendarSelectedDateKey));
        if (!this.isStandaloneCalendar || !this.calendarSelectedDateKey) {
            return;
        }
        const files = this.calendarDateMatches.get(this.calendarSelectedDateKey) ?? [];
        if (files.length === 0 && !this.plugin.settings.dailyNote.enabled) {
            this.calendarSelectedDateKey = null;
            this.calendarResultsEl.removeClass("is-visible");
            return;
        }
        const header = this.calendarResultsEl.createDiv("fcn-calendar-results-header");
        header.createSpan({ text: this.calendarSelectedDateKey, cls: "fcn-calendar-results-date" });
        header.createSpan({ text: t("{0} 个文件", [files.length]), cls: "fcn-calendar-results-count" });
        const list = this.calendarResultsEl.createDiv("fcn-calendar-results-list");
        list.dataset.date = this.calendarSelectedDateKey;
        this.updateCalendarCreateAction();
        this.calendarVirtualList = new CalendarVirtualList(list, files, (file, parent) => {
            const row = parent.createEl("button", {
                cls: "fcn-file-item fcn-calendar-results-item",
                attr: { type: "button", title: file.path, "aria-label": t("打开 {0}", [file.path]) }
            });
            if (this.plugin.settings.calendarShowFileIcons) {
                const icon = row.createSpan("fcn-item-icon");
                setIcon(icon, "file-text");
            }
            const text = row.createDiv("fcn-calendar-results-text");
            text.createSpan({ text: file.name, cls: "fcn-calendar-results-name" });
            text.createSpan({ text: file.parent?.path ?? this.plugin.app.vault.getName(), cls: "fcn-calendar-results-path" });
            row.addEventListener("click", () => void this.openFile(file));
            return row;
        });
        list.scrollTop = scrollTop;
        this.calendarVirtualList.refresh();
    }

    private getCalendarWeekStart(date: Date): Date {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        return start;
    }

    private renderCalendarWeekNumbers(): void {
        if (!this.calendarWeekNumbersEl) {
            return;
        }
        this.calendarWeekNumbersEl.empty();
        this.calendarWeekNumbersEl.createDiv("fcn-calendar-week-number-spacer");
        const date = this.calendar?.getDate() ?? new Date();
        const firstDay = this.calendarDisplayMode === "week"
            ? this.getCalendarWeekStart(date)
            : new Date(date.getFullYear(), date.getMonth(), 1);
        const leadingDays = this.calendarDisplayMode === "week" ? 0 : (firstDay.getDay() + 6) % 7;
        const firstVisibleDate = this.calendarDisplayMode === "week"
            ? firstDay
            : new Date(date.getFullYear(), date.getMonth(), 1 - leadingDays);
        const rowCount = this.calendarDisplayMode === "week" ? 1 : 6;
        for (let row = 0; row < rowCount; row += 1) {
            const weekDate = new Date(firstVisibleDate);
            weekDate.setDate(firstVisibleDate.getDate() + row * 7);
            this.calendarWeekNumbersEl.createDiv({
                cls: "fcn-calendar-week-number",
                text: String(this.getIsoWeekNumber(weekDate))
            });
        }
    }

    private getIsoWeekNumber(date: Date): number {
        const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const day = target.getUTCDay() || 7;
        target.setUTCDate(target.getUTCDate() + 4 - day);
        const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
        return Math.ceil((((target.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    }

    private renderNavigation(): void {
        const entries = this.plugin.getNavigationEntries();
        const rootEntry = entries[0];
        const navigableEntries = entries.filter(entry => entry.kind !== "root");

        if (this.plugin.settings.showRootFoldersAtTop) {
            this.navigationEl.empty();
            if (this.rootFolderGrid && this.rootFolderExpandButton) {
                // Keep the toolbar DOM (and its icon buttons) stable while a
                // selection refreshes. Rebuilding it here makes every click
                // visibly flash the locate/settings/sort controls.
                this.updateTopRootFolders(rootEntry, navigableEntries);
            } else {
                this.renderTopRootFolders(rootEntry, navigableEntries);
            }
            return;
        }

        this.rootFolderResizeObserver?.disconnect();
        this.rootFolderGrid = null;
        this.rootFolderExpandButton = null;
        this.topNavigationFilterButton = null;
        this.navigationEl.empty();
        this.topRootFolderPane.empty();
        entries.forEach(entry => this.createNavigationRow(
            this.navigationEl,
            entry,
            entry.kind === "custom" ? "fcn-custom-folder-list-item" : undefined
        ));
    }

    private renderTopRootFolders(rootEntry: NavigationEntry, rootFolders: NavigationEntry[]): void {
        this.navigationEl.empty();
        this.topRootFolderPane.empty();
        const topSection = this.topRootFolderPane.createDiv("fcn-root-folder-section");
        const toolbar = topSection.createDiv("fcn-root-folder-toolbar");
        this.createNavigationRow(toolbar, rootEntry, "fcn-root-vault-item");
        const toolbarActions = toolbar.createDiv("fcn-pane-actions");
        this.topNavigationFilterButton = this.createNavigationFilterButton(toolbarActions);
        this.rootFolderExpandButton = toolbarActions.createEl("button", {
            cls: "fcn-root-folder-expand clickable-icon",
            attr: { type: "button", "aria-label": t("展开更多一级目录") }
        });
        this.rootFolderExpandButton.createSpan("fcn-root-folder-expand-icon");
        this.rootFolderExpandButton.createSpan("fcn-root-folder-expand-label");
        this.createLocateButton(toolbarActions);
        this.createSettingsButton(toolbarActions);
        this.rootFolderGrid = topSection.createDiv("fcn-root-folder-grid");
        this.rootFolderGrid.setCssProps({
            "--fcn-visible-root-rows": String(this.plugin.settings.rootFolderVisibleRows)
        });
        rootFolders.forEach(entry => this.createNavigationRow(this.rootFolderGrid as HTMLElement, entry, "fcn-root-folder-item"));
        this.rootFolderExpandButton.addEventListener("click", () => {
            this.rootFoldersExpanded = !this.rootFoldersExpanded;
            this.updateRootFolderOverflow();
        });
        this.updateRootFolderOverflow();
        this.rootFolderResizeObserver?.observe(this.rootFolderGrid);
    }

    /**
     * Updates the top root-folder tags without recreating the toolbar. Most
     * refreshes only change the selected/filter state, so preserving the
     * existing rows prevents icon repaint and layout flicker.
     */
    private updateTopRootFolders(rootEntry: NavigationEntry, rootFolders: NavigationEntry[]): void {
        if (!this.rootFolderGrid || !this.rootFolderExpandButton) {
            this.renderTopRootFolders(rootEntry, rootFolders);
            return;
        }

        const expectedEntries = [rootEntry, ...rootFolders];
        const existingRows = Array.from(
            this.topRootFolderPane.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]')
        );
        const canReuseRows = existingRows.length === expectedEntries.length && expectedEntries.every((entry, index) => {
            const row = existingRows[index];
            return row?.dataset.fcnPath === entry.path &&
                row.querySelector<HTMLElement>(".fcn-item-name")?.textContent === this.getNavigationEntryDisplayName(entry);
        });

        if (!canReuseRows) {
            this.rootFolderGrid.empty();
            rootFolders.forEach(entry => this.createNavigationRow(this.rootFolderGrid as HTMLElement, entry, "fcn-root-folder-item"));
        }

        const entriesByPath = new Map(expectedEntries.map(entry => [entry.path, entry]));
        this.topRootFolderPane
            .querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]')
            .forEach(row => {
                const entry = entriesByPath.get(row.dataset.fcnPath ?? "");
                if (entry) {
                    this.updateNavigationRowState(row, entry);
                }
            });
        this.updateRootFolderOverflow();
    }

    private createLocateButton(parent: HTMLElement): HTMLButtonElement {
        const button = parent.createEl("button", {
            cls: "fcn-icon-button clickable-icon",
            attr: { type: "button", "aria-label": t("定位当前笔记") }
        });
        setIcon(button, "locate-fixed");
        button.addEventListener("click", () => this.revealActiveFile());
        return button;
    }

    private createSettingsButton(parent: HTMLElement): HTMLButtonElement {
        const button = parent.createEl("button", {
            cls: "fcn-icon-button clickable-icon",
            attr: { type: "button", "aria-label": t("打开目录文件列表设置") }
        });
        setIcon(button, "settings");
        button.addEventListener("click", () => this.plugin.openSettings());
        return button;
    }

    private createNavigationFilterButton(parent: HTMLElement): HTMLButtonElement {
        const button = parent.createEl("button", {
            cls: "fcn-filter-badge fcn-navigation-filter-badge is-hidden",
            attr: { type: "button", title: t("点击清除筛选") }
        });
        button.addEventListener("click", () => this.clearFilter());
        return button;
    }

    private updateNavigationRowState(row: HTMLElement, entry: NavigationEntry): void {
        row.toggleClass("is-selected", entry.path === this.navigationBasePath);
        row.toggleClass(
            "is-filtered-out",
            this.isNavigationFiltering() && !filterNameMatches(entry.name, this.filterState?.query ?? "")
        );
    }

    private createItemIcon(parent: HTMLElement, iconName: string | null): void {
        if (!iconName) {
            return;
        }
        const icon = parent.createSpan("fcn-item-icon");
        setIcon(icon, iconName);
    }

    /**
     * Resolve the static icon used outside the vertical tree. Opening a folder
     * into another horizontal column must not make its icon point down or look
     * opened because the item itself is not expanded in place.
     */
    private getFolderStateIcon(_folder: TFolder, _columnIndex?: number): string | null {
        if (this.plugin.settings.folderIconStyle === "none") {
            return null;
        }
        if (this.plugin.settings.folderIconStyle === "chevron") {
            return "chevron-right";
        }
        return "folder-closed";
    }

    /**
     * Resolve the folder icon used by the vertical tree. Its expanded state is
     * independent of the horizontal column path, so do not infer it from a
     * sibling column that may have been recycled during a refresh.
     */
    private getVerticalTreeFolderIcon(folder: TFolder): string | null {
        if (this.plugin.settings.folderIconStyle === "none") {
            return null;
        }
        const isExpanded = this.verticalTreeExpandedPaths.has(folder.path);
        if (this.plugin.settings.folderIconStyle === "chevron") {
            return isExpanded ? "chevron-down" : "chevron-right";
        }
        return isExpanded ? "folder-open" : "folder-closed";
    }

    private getFolderNoteIcon(): string | null {
        return this.plugin.settings.folderIconStyle === "none" ? null : "bookmark";
    }

    private getFileIcon(file: TFile): string | null {
        if (this.plugin.settings.fileIconStyle === "none") {
            return null;
        }
        if (this.plugin.settings.fileIconStyle === "file") {
            return "file";
        }

        const extension = file.extension.toLocaleLowerCase();
        if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif"].includes(extension)) {
            return "image";
        }
        if (["mp3", "wav", "flac", "ogg", "m4a", "aac"].includes(extension)) {
            return "music";
        }
        if (["mp4", "mov", "mkv", "avi", "webm", "m4v"].includes(extension)) {
            return "film";
        }
        if (["ts", "tsx", "js", "jsx", "py", "java", "kt", "go", "rs", "c", "cpp", "h", "css", "scss", "html", "xml", "yaml", "yml", "sh", "sql"].includes(extension)) {
            return "code-2";
        }
        if (extension === "json") {
            return "braces";
        }
        if (["csv", "tsv", "xls", "xlsx", "ods"].includes(extension)) {
            return "table-2";
        }
        if (["ppt", "pptx", "key"].includes(extension)) {
            return "presentation";
        }
        if (["zip", "rar", "7z", "tar", "gz", "bz2"].includes(extension)) {
            return "archive";
        }
        if (["md", "txt", "pdf", "doc", "docx", "rtf"].includes(extension)) {
            return "file-text";
        }
        return "file";
    }

    private createNavigationRow(parent: HTMLElement, entry: NavigationEntry, extraClass?: string, depth = 0): HTMLElement {
        const row = parent.createDiv(`fcn-navigation-item${extraClass ? ` ${extraClass}` : ""}`);
        const isTopFolderTag = extraClass?.includes("fcn-root-folder-item") ?? false;
        if (entry.kind === "root-folder" && !isTopFolderTag) {
            row.addClass("fcn-root-folder-list-item");
        }
        row.toggleClass("is-selected", entry.path === this.navigationBasePath);
        row.toggleClass("is-filtered-out", this.isNavigationFiltering() && !filterNameMatches(entry.name, this.filterState?.query ?? ""));
        row.setAttribute("role", "button");
        row.setAttribute("tabindex", "0");
        row.dataset.fcnRow = "navigation";
        row.dataset.fcnPath = entry.path;
        if (depth > 0) {
            row.setCssStyles({ paddingLeft: `${7 + depth * 14}px` });
        }

        const folder = entry.kind === "root" ? null : this.plugin.getFolder(entry.path);
        this.setRainbowIndex(row, entry.path || "__vault_root__");
        this.createItemIcon(
            row,
            entry.kind === "root" || isTopFolderTag || !folder
                ? entry.kind === "root" ? "vault" : null
                : this.getFolderStateIcon(folder)
        );
        row.createSpan({
            text: this.getNavigationEntryDisplayName(entry),
            cls: "fcn-item-name"
        });
        if (folder && this.plugin.settings.hoverPreviewFolderNotes) {
            this.bindHoverPreview(row, this.getFolderNote(folder, true));
        }

        row.addEventListener("click", () => this.selectNavigationPath(entry.path, false));
        row.addEventListener("contextmenu", event => {
            event.preventDefault();
            this.markKeyboardSelection(row);
            row.focus();
            const folder = this.plugin.getFolder(entry.path);
            if (folder) {
                this.showFolderContextMenu(folder, row, event);
            } else {
                this.showNavigationMenu(event);
            }
        });
        if (folder) {
            this.enableMoveDropTarget(row, folder, entry.kind === "root-folder" || entry.kind === "custom");
        }
        if (entry.kind === "root-folder" || entry.kind === "custom") {
            this.enableNavigationEntryDragging(row, entry.path);
        }
        return row;
    }

    private getNavigationEntryDisplayName(entry: NavigationEntry): string {
        const folder = entry.kind === "root" ? null : this.plugin.getFolder(entry.path);
        const isCustomFolderShortcut = entry.kind === "custom" && this.plugin.settings.customFolders.includes(entry.path);
        const customFolderDisplayName = isCustomFolderShortcut
            ? this.plugin.settings.customFolderNames[entry.path]?.trim() ?? ""
            : "";
        // A non-empty custom label wins; clearing it falls back to the
        // configured folder-note property (usually the first alias).
        return folder && !customFolderDisplayName
            ? this.getItemDisplayName(folder, entry.name, this.plugin.settings.useRootFolderPropertyNames)
            : entry.name;
    }

    /**
     * Gives a directory-derived, stable rainbow hue to elements rendered in
     * the colourful theme. The path, rather than its position in a list, is
     * used as the seed so reordering root folders never changes their colour.
     */
    private setRainbowIndex(element: HTMLElement, seed: string): void {
        let hash = 0;
        for (let index = 0; index < seed.length; index += 1) {
            hash = ((hash * 31) + seed.charCodeAt(index)) >>> 0;
        }
        element.dataset.fcnRainbow = String(hash % 7);
    }

    private enableNavigationEntryDragging(row: HTMLElement, path: string): void {
        row.draggable = true;
        row.addClass("fcn-root-folder-draggable");
        row.addEventListener("dragstart", event => {
            this.clearNavigationDragState();
            this.clearItemDragState();
            this.draggedNavigationPath = path;
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("application/x-folder-column-navigator-navigation-path", path);
                event.dataTransfer.setData("text/plain", path);
            }
            row.addClass("is-root-folder-dragging");
        });
        row.addEventListener("dragover", event => {
            if (!this.draggedNavigationPath || this.draggedNavigationPath === path) {
                return;
            }
            event.preventDefault();
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "move";
            }
            this.showRootFolderDropIndicator(row, event);
        });
        row.addEventListener("dragleave", event => {
            if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) {
                return;
            }
            row.removeClass("is-root-folder-drop-before", "is-root-folder-drop-after");
        });
        row.addEventListener("drop", event => {
            const draggedPath = this.draggedNavigationPath;
            if (!draggedPath || draggedPath === path) {
                return;
            }
            event.preventDefault();
            const insertAfter = this.isRootFolderDropAfter(row, event);
            const navigationOrder = this.plugin.getNavigationOrder().filter(item => item !== draggedPath);
            const targetIndex = navigationOrder.indexOf(path);
            if (targetIndex < 0) {
                this.clearNavigationDragState();
                return;
            }
            navigationOrder.splice(targetIndex + (insertAfter ? 1 : 0), 0, draggedPath);
            this.clearNavigationDragState();
            this.clearItemDragState();
            void this.plugin.reorderNavigationEntries(navigationOrder);
        });
        row.addEventListener("dragend", () => {
            this.clearNavigationDragState();
            this.clearItemDragState();
        });
    }

    private isRootFolderDropAfter(row: HTMLElement, event: DragEvent): boolean {
        const rect = row.getBoundingClientRect();
        return row.parentElement === this.rootFolderGrid
            ? event.clientX >= rect.left + rect.width / 2
            : event.clientY >= rect.top + rect.height / 2;
    }

    private showRootFolderDropIndicator(row: HTMLElement, event: DragEvent): void {
        this.containerEl.querySelectorAll<HTMLElement>(".is-root-folder-drop-before, .is-root-folder-drop-after").forEach(item => {
            item.removeClass("is-root-folder-drop-before", "is-root-folder-drop-after");
        });
        row.addClass(this.isRootFolderDropAfter(row, event) ? "is-root-folder-drop-after" : "is-root-folder-drop-before");
    }

    private clearNavigationDragState(): void {
        this.containerEl.querySelectorAll<HTMLElement>(
            ".is-root-folder-dragging, .is-root-folder-drop-before, .is-root-folder-drop-after"
        ).forEach(item => item.removeClass("is-root-folder-dragging", "is-root-folder-drop-before", "is-root-folder-drop-after"));
        this.draggedNavigationPath = null;
    }

    private enableItemDragging(row: HTMLElement, item: TAbstractFile): void {
        row.draggable = true;
        row.addClass("fcn-item-draggable");
        row.addEventListener("dragstart", event => this.startItemDrag(row, item, event));
        row.addEventListener("dragend", () => this.clearItemDragState());
    }

    private startItemDrag(row: HTMLElement, item: TAbstractFile, event: DragEvent): void {
        this.clearNavigationDragState();
        this.clearItemDragState();
        if (!this.selectedItemPaths.has(item.path)) {
            this.replaceSelection(item);
            this.updateSelectionClasses();
        }
        const selectedItems = this.getSelectedItems();
        this.draggedItemPaths = selectedItems.length > 0
            ? selectedItems.map(selected => selected.path)
            : [item.path];
        this.draggedItemPaths.forEach(path => {
            this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="column"]').forEach(candidate => {
                if (candidate.dataset.fcnPath === path) {
                    candidate.addClass("is-item-dragging");
                }
            });
        });
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("application/x-folder-column-navigator-paths", JSON.stringify(this.draggedItemPaths));
            event.dataTransfer.setData("text/plain", this.draggedItemPaths.join("\n"));
        }
    }

    private enableMoveDropTarget(row: HTMLElement, folder: TFolder, isRootFolderReorderTarget = false): void {
        row.addEventListener("dragover", event => {
            if (isRootFolderReorderTarget && this.draggedNavigationPath) {
                return;
            }
            const items = this.getDraggedItems();
            if (items.length === 0 || !this.canMoveItemsTo(items, folder)) {
                return;
            }
            event.preventDefault();
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "move";
            }
            row.addClass("is-move-drop-target");
            this.scheduleDragTargetExpansion(folder, row);
        });
        row.addEventListener("dragleave", event => {
            if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) {
                return;
            }
            row.removeClass("is-move-drop-target");
            this.cancelDragTargetExpansion(folder.path);
        });
        row.addEventListener("drop", event => {
            if (isRootFolderReorderTarget && this.draggedNavigationPath) {
                return;
            }
            const items = this.getDraggedItems();
            if (items.length === 0 || !this.canMoveItemsTo(items, folder)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            this.clearItemDragState();
            void this.moveItemsTo(items, folder);
        });
    }

    private getDraggedItems(): TAbstractFile[] {
        return this.draggedItemPaths
            .map(path => this.plugin.app.vault.getAbstractFileByPath(path))
            .filter((item): item is TAbstractFile => item instanceof TFile || item instanceof TFolder);
    }

    private enableColumnMoveDropTarget(column: HTMLElement, folder: TFolder): void {
        column.addEventListener("dragover", event => {
            if (event.defaultPrevented) {
                return;
            }
            const items = this.getDraggedItems();
            if (items.length === 0 || !this.canMoveItemsTo(items, folder)) {
                return;
            }
            event.preventDefault();
            column.addClass("is-column-move-drop-target");
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "move";
            }
        });
        column.addEventListener("dragleave", event => {
            if (!(event.relatedTarget instanceof Node) || !column.contains(event.relatedTarget)) {
                column.removeClass("is-column-move-drop-target");
            }
        });
        column.addEventListener("drop", event => {
            if (event.defaultPrevented) {
                return;
            }
            const items = this.getDraggedItems();
            if (items.length === 0 || !this.canMoveItemsTo(items, folder)) {
                return;
            }
            event.preventDefault();
            column.removeClass("is-column-move-drop-target");
            this.clearItemDragState();
            void this.moveItemsTo(items, folder);
        });
    }

    private enableItemReorderDropTarget(
        row: HTMLElement,
        targetItem: TAbstractFile,
        parent: TFolder,
        canDropIntoFolder: boolean
    ): void {
        row.addEventListener("dragover", event => {
            const items = this.getDraggedItems();
            if (items.length === 0 || items.some(item => item.path === targetItem.path)) {
                return;
            }
            const zone = this.getItemDropZone(row, event, canDropIntoFolder);
            if (zone === "inside" && targetItem instanceof TFolder && this.canMoveItemsTo(items, targetItem)) {
                event.preventDefault();
                event.stopPropagation();
                row.removeClass("is-item-drop-before", "is-item-drop-after");
                row.addClass("is-move-drop-target");
                this.scheduleDragTargetExpansion(targetItem, row);
                return;
            }
            if (zone !== "inside" && this.canReorderItems(items, targetItem, parent)) {
                event.preventDefault();
                event.stopPropagation();
                row.removeClass("is-move-drop-target");
                row.toggleClass("is-item-drop-before", zone === "before");
                row.toggleClass("is-item-drop-after", zone === "after");
                this.cancelDragTargetExpansion();
            }
        });
        row.addEventListener("dragleave", event => {
            if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) {
                return;
            }
            row.removeClass("is-move-drop-target", "is-item-drop-before", "is-item-drop-after");
            this.cancelDragTargetExpansion(targetItem.path);
        });
        row.addEventListener("drop", event => {
            const items = this.getDraggedItems();
            if (items.length === 0 || items.some(item => item.path === targetItem.path)) {
                return;
            }
            const zone = this.getItemDropZone(row, event, canDropIntoFolder);
            if (zone === "inside" && targetItem instanceof TFolder && this.canMoveItemsTo(items, targetItem)) {
                event.preventDefault();
                event.stopPropagation();
                this.clearItemDragState();
                void this.moveItemsTo(items, targetItem);
                return;
            }
            if (zone !== "inside" && this.canReorderItems(items, targetItem, parent)) {
                event.preventDefault();
                event.stopPropagation();
                const insertAfter = zone === "after";
                this.clearItemDragState();
                void this.reorderItems(items, targetItem, parent, insertAfter);
            }
        });
    }

    private getItemDropZone(row: HTMLElement, event: DragEvent, canDropInside: boolean): "before" | "inside" | "after" {
        const rect = row.getBoundingClientRect();
        const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
        if (!canDropInside) {
            return ratio < 0.5 ? "before" : "after";
        }
        return ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "inside";
    }

    private scheduleDragTargetExpansion(folder: TFolder, row: HTMLElement): void {
        if (this.dragExpandedTargetPath === folder.path || this.dragHoverTargetPath === folder.path) {
            return;
        }
        this.cancelDragTargetExpansion();
        this.dragExpandedTargetPath = null;
        this.dragHoverTargetPath = folder.path;
        this.dragExpandTimer = window.setTimeout(() => {
            this.dragExpandTimer = null;
            if (this.dragHoverTargetPath !== folder.path) {
                return;
            }
            this.dragExpandedTargetPath = folder.path;
            this.expandDragTarget(folder, row);
        }, DRAG_EXPAND_DELAY_MS);
    }

    private cancelDragTargetExpansion(path?: string): void {
        if (path && this.dragHoverTargetPath !== path) {
            return;
        }
        if (this.dragExpandTimer !== null) {
            window.clearTimeout(this.dragExpandTimer);
            this.dragExpandTimer = null;
        }
        this.dragHoverTargetPath = null;
    }

    private expandDragTarget(folder: TFolder, row: HTMLElement): void {
        const columnIndex = Number(row.dataset.fcnColumn);
        if (Number.isInteger(columnIndex)) {
            this.openFolderColumn(folder.path, columnIndex, false);
            return;
        }
        this.previewNavigationPath(folder.path);
    }

    private clearItemDragState(): void {
        this.cancelDragTargetExpansion();
        this.dragExpandedTargetPath = null;
        this.draggedItemPaths = [];
        this.containerEl?.querySelectorAll<HTMLElement>(
            ".is-item-dragging, .is-move-drop-target, .is-column-move-drop-target, .is-group-drop-target, .is-item-drop-before, .is-item-drop-after"
        ).forEach(item => {
            item.removeClass(
                "is-item-dragging",
                "is-move-drop-target",
                "is-column-move-drop-target",
                "is-group-drop-target",
                "is-item-drop-before",
                "is-item-drop-after"
            );
        });
    }

    private renderFolderTree(parent: HTMLElement, folder: TFolder, depth: number): void {
        const children = folder.children
            .filter((child): child is TFolder => child instanceof TFolder)
            .filter(child => !this.plugin.isHiddenByPattern(child.path))
            .sort(compareNames);
        children.forEach(child => {
            this.createNavigationRow(parent, { path: child.path, name: child.name, kind: "custom" }, "fcn-tree-item", depth);
            this.renderFolderTree(parent, child, depth + 1);
        });
    }

    private updateRootFolderOverflow(): void {
        if (!this.rootFolderGrid || !this.rootFolderExpandButton) {
            return;
        }
        const visibleRows = Math.max(1, this.plugin.settings.rootFolderVisibleRows);
        const gridRect = this.rootFolderGrid.getBoundingClientRect();
        const paddingBottom = Number.parseFloat(getComputedStyle(this.rootFolderGrid).paddingBottom) || 0;
        const rowBottoms: number[] = [];
        let rowTop: number | null = null;
        this.rootFolderGrid
            .querySelectorAll<HTMLElement>(".fcn-root-folder-item:not(.is-filtered-out)")
            .forEach(item => {
                const rect = item.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) {
                    return;
                }
                if (rowTop === null || Math.abs(rect.top - rowTop) > 1) {
                    rowTop = rect.top;
                    rowBottoms.push(rect.bottom);
                } else {
                    rowBottoms[rowBottoms.length - 1] = Math.max(
                        rowBottoms[rowBottoms.length - 1],
                        rect.bottom
                    );
                }
            });
        const hasOverflow = rowBottoms.length > visibleRows;
        if (!hasOverflow) {
            this.rootFoldersExpanded = false;
        }
        const collapsedRowIndex = Math.min(visibleRows, rowBottoms.length) - 1;
        if (collapsedRowIndex >= 0) {
            const collapsedHeight = Math.ceil(
                rowBottoms[collapsedRowIndex] - gridRect.top + paddingBottom
            );
            this.rootFolderGrid.setCssProps({
                "--fcn-root-folder-collapsed-height": `${collapsedHeight}px`
            });
        }
        this.rootFolderGrid.toggleClass("is-expanded", this.rootFoldersExpanded && hasOverflow);
        this.rootFolderExpandButton.toggleClass("is-hidden", !hasOverflow);
        const icon = this.rootFolderExpandButton.querySelector<HTMLElement>(".fcn-root-folder-expand-icon");
        const label = this.rootFolderExpandButton.querySelector<HTMLElement>(".fcn-root-folder-expand-label");
        if (icon) {
            this.setIconIfChanged(icon, this.rootFoldersExpanded ? "chevron-up" : "chevron-down");
        }
        label?.setText(this.rootFoldersExpanded ? t("收起") : t("展开"));
        this.rootFolderExpandButton.setAttribute(
            "aria-label",
            this.rootFoldersExpanded ? t("收起一级目录") : t("展开更多一级目录")
        );
    }

    private renderHeader(): void {
        const activePath = this.columnPaths[this.activeColumnIndex] ?? this.columnPaths[this.columnPaths.length - 1] ?? ROOT_PATH;
        const folder = this.plugin.getFolder(activePath) ?? this.plugin.app.vault.getRoot();
        this.breadcrumbEl.setText(folder.path === ROOT_PATH ? this.plugin.app.vault.getName() : folder.path);
        this.sortSelect.value = this.plugin.settings.sortField;
        this.setIconIfChanged(
            this.sortDirectionButton,
            this.plugin.settings.sortDirection === "asc" ? "arrow-up" : "arrow-down"
        );
        this.sortDirectionButton.disabled = this.plugin.settings.sortField === "custom";
        this.sortDirectionButton.setAttribute(
            "aria-label",
            this.plugin.settings.sortField === "custom"
                ? t("自定义排序由拖拽顺序决定")
                : this.plugin.settings.sortDirection === "asc" ? t("当前正序，点击切换为倒序") : t("当前倒序，点击切换为正序")
        );
        this.updateNavigationFilterButtons();
    }

    private setIconIfChanged(element: HTMLElement, iconName: string): void {
        if (element.dataset.fcnIconName === iconName) {
            return;
        }
        setIcon(element, iconName);
        element.dataset.fcnIconName = iconName;
    }

    private updateNavigationFilterButtons(): void {
        const navigationFilterQuery = this.filterState?.scope.area === "navigation" ? this.filterState.query : "";
        [this.sideNavigationFilterButton, this.topNavigationFilterButton].forEach(button => {
            if (!button) {
                return;
            }
            button.toggleClass("is-hidden", !navigationFilterQuery);
            button.setText(navigationFilterQuery ? t("筛选：{0}", [navigationFilterQuery]) : "");
        });
    }

    private renderColumns(): void {
        const scrollLeft = this.columnsEl.scrollLeft;
        // Rebuilding rows after selecting a file must not reset existing columns
        // to the top. Key by directory, not index: a new directory starts at zero.
        const scrollPositions = new Map<string, number>();
        this.columnsEl.querySelectorAll<HTMLElement>(".fcn-column").forEach(column => {
            const list = column.querySelector<HTMLElement>(".fcn-column-list");
            if (list && column.dataset.fcnPath !== undefined) {
                scrollPositions.set(column.dataset.fcnPath, list.scrollTop);
            }
        });
        this.columnsEl.empty();
        const columnCount = this.getRenderedColumnCount();
        this.columnPaths.slice(0, columnCount).forEach((path, columnIndex) => this.renderColumn(path, columnIndex));
        this.columnsEl.querySelectorAll<HTMLElement>(".fcn-column").forEach(column => {
            const list = column.querySelector<HTMLElement>(".fcn-column-list");
            const scrollTop = scrollPositions.get(column.dataset.fcnPath ?? "");
            if (list && scrollTop !== undefined) {
                list.scrollTop = scrollTop;
            }
        });
        this.activeColumnIndex = Math.max(0, Math.min(this.activeColumnIndex, columnCount - 1));
        this.columnsEl.toggleClass("fcn-align-next-column", !["none", "next-right"].includes(this.plugin.settings.columnClickAlignment));
        const lastColumn = this.columnsEl.querySelector<HTMLElement>(".fcn-column:last-child");
        this.columnsEl.setCssProps({
            "--fcn-last-column-width": `${lastColumn?.getBoundingClientRect().width ?? 0}px`
        });
        this.columnsEl.scrollLeft = scrollLeft;
        // Rendering is not navigation: only explicit keyboard/reveal actions
        // should scroll a column into view, never a mouse selection refresh.
    }

    private getRenderedColumnCount(): number {
        if (!this.plugin.settings.verticalTreeEnabled ||
            this.columnPaths.length <= this.plugin.settings.verticalTreeMaxColumns) {
            return this.columnPaths.length;
        }
        return this.plugin.settings.verticalTreeMaxColumns;
    }

    private syncVerticalTreeExpansionFromColumnPaths(): void {
        this.columnPaths
            .slice(this.plugin.settings.verticalTreeMaxColumns)
            .forEach(path => {
                if (this.plugin.getFolder(path)) {
                    this.verticalTreeExpandedPaths.add(path);
                }
            });
    }

    private isVerticalTreeColumn(columnIndex: number): boolean {
        return this.plugin.settings.verticalTreeEnabled &&
            this.columnPaths.length > this.plugin.settings.verticalTreeMaxColumns &&
            columnIndex === this.plugin.settings.verticalTreeMaxColumns - 1;
    }

    private willOpenIntoVerticalTree(columnIndex: number): boolean {
        return this.plugin.settings.verticalTreeEnabled &&
            columnIndex === this.plugin.settings.verticalTreeMaxColumns - 1 &&
            this.columnPaths.length >= this.plugin.settings.verticalTreeMaxColumns;
    }

    private renderColumn(path: string, columnIndex: number): void {
        const folder = this.plugin.getFolder(path);
        if (!folder) {
            return;
        }

        const column = this.columnsEl.createDiv("fcn-column");
        this.enableDirectoryContextMenu(column, folder, columnIndex);
        column.toggleClass("fcn-vertical-tree-column", this.isVerticalTreeColumn(columnIndex));
        column.dataset.fcnColumn = String(columnIndex);
        column.dataset.fcnPath = path;
        this.setRainbowIndex(column, path || "__vault_root__");
        column.setCssProps({
            "--fcn-column-min-width": `${this.plugin.settings.columnMinWidth}px`,
            "--fcn-column-max-width": `${this.plugin.settings.columnMaxWidth}px`,
            "--fcn-column-width": `${this.getColumnWidth(path)}px`
        });
        const header = column.createDiv("fcn-column-header");
        header.createSpan({ text: folder.path === ROOT_PATH ? this.plugin.app.vault.getName() : folder.name });
        const filterQuery = this.getColumnFilterQuery(columnIndex);
        if (filterQuery) {
            const filterBadge = header.createEl("button", {
                cls: "fcn-filter-badge",
                text: t("筛选：{0}", [filterQuery]),
                attr: { type: "button", title: t("点击或按 Esc 清除筛选") }
            });
            filterBadge.addEventListener("click", () => this.clearFilter());
        }
        const list = column.createDiv("fcn-column-list");
        this.enableColumnMoveDropTarget(column, folder);
        const divider = column.createDiv("fcn-column-resize-divider");
        divider.setAttribute("role", "separator");
        divider.setAttribute("aria-label", t("调整“{0}”列宽度", [folder.name]));
        divider.addEventListener("pointerdown", event => this.startColumnResize(event, path));

        if (columnIndex > 0 || path !== this.navigationBasePath) {
            this.addSpecialListItem(list, columnIndex, t("返回上一级"),
                this.canReturnWithinCurrentColumn(columnIndex) ? "arrow-up" : "arrow-left", () => {
                if (this.returnWithinCurrentColumn(columnIndex)) return;
                if (this.collapseVerticalTreeLevel(columnIndex)) {
                    return;
                }
                this.columnPaths = this.columnPaths.slice(0, columnIndex);
                this.selectedFilePath = null;
                this.activeColumnIndex = columnIndex - 1;
                this.refresh();
                this.focusFirstColumnItem(columnIndex - 1);
            });
        }

        if (this.isVerticalTreeColumn(columnIndex)) {
            this.renderVerticalTreeItems(list, folder, columnIndex, filterQuery);
            this.updateColumnPreferredWidth(column, path);
            return;
        }

        const children = [...folder.children]
            .filter(child => !this.plugin.isHiddenByPattern(child.path))
            .filter(child => !filterQuery || filterNameMatches(child.name, filterQuery))
            .sort((a, b) => this.compareItems(a, b, folder));
        if (children.length === 0) {
            const empty = list.createDiv("fcn-empty-state");
            empty.setText(filterQuery ? t("未找到“{0}”相关条目", [filterQuery]) : t("此目录暂无文件或子目录"));
            this.updateColumnPreferredWidth(column, path);
            return;
        }

        const groups = this.getItemGroups(children);
        let itemIndex = 0;
        groups.forEach(group => {
            if (group.key) {
                this.addItemGroupHeader(list, group, columnIndex, path);
            }
            if (!this.isItemGroupExpanded(group, path)) {
                return;
            }
            group.items.forEach(child => {
                if (child instanceof TFolder) {
                    this.addFolderListItem(list, child, columnIndex, itemIndex);
                } else if (child instanceof TFile) {
                    this.addFileListItem(list, child, columnIndex, itemIndex, this.isFolderNote(child, folder));
                }
                itemIndex += 1;
            });
        });
        this.updateColumnPreferredWidth(column, path);
    }

    /** Cover the full directory surface, including headers, padding and empty states. */
    private enableDirectoryContextMenu(container: HTMLElement, folder: TFolder, columnIndex?: number): void {
        container.tabIndex = -1;
        container.addEventListener("contextmenu", event => {
            const target = event.targetNode?.instanceOf(Element) ? event.targetNode : null;
            // Row/group handlers bubble here too. Never replace their menus or
            // turn a toolbar/filter/resize control into a background action.
            if (!target || target.closest(
                ".fcn-navigation-item, .fcn-file-item, .fcn-item-group-header, button, input, select, textarea, [role='separator']"
            )) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (columnIndex !== undefined) {
                this.activeColumnIndex = columnIndex;
                this.renderHeader();
            }
            container.focus({ preventScroll: true });
            // Omit the child-row column index: this directory is already open.
            this.showFolderContextMenu(folder, container, event);
        });
    }

    private renderVerticalTreeItems(
        list: HTMLElement,
        folder: TFolder,
        columnIndex: number,
        filterQuery: string
    ): void {
        const expandedPaths = new Set(this.verticalTreeExpandedPaths);
        let itemIndex = 0;
        let hasRenderableChildren = false;
        const renderFolderItems = (currentFolder: TFolder, depth: number): void => {
            const children = [...currentFolder.children]
                .filter(child => !this.plugin.isHiddenByPattern(child.path))
                .filter(child => !filterQuery || this.verticalTreeItemMatches(child, filterQuery))
                .sort((a, b) => this.compareItems(a, b, currentFolder));
            if (children.length === 0) {
                return;
            }
            hasRenderableChildren = true;
            this.getItemGroups(children).forEach(group => {
                if (group.key) {
                    this.addItemGroupHeader(list, group, columnIndex, currentFolder.path);
                }
                if (!this.isItemGroupExpanded(group, currentFolder.path)) {
                    return;
                }
                group.items.forEach(child => {
                    if (child instanceof TFolder) {
                        this.addFolderListItem(list, child, columnIndex, itemIndex, currentFolder.path, depth);
                    } else if (child instanceof TFile) {
                        this.addFileListItem(
                            list,
                            child,
                            columnIndex,
                            itemIndex,
                            this.isFolderNote(child, currentFolder),
                            currentFolder.path,
                            depth
                        );
                    }
                    itemIndex += 1;
                    if (child instanceof TFolder && expandedPaths.has(child.path)) {
                        renderFolderItems(child, depth + 1);
                    }
                });
            });
        };
        renderFolderItems(folder, 0);
        if (itemIndex === 0 && !hasRenderableChildren) {
            const empty = list.createDiv("fcn-empty-state");
            empty.setText(filterQuery ? t("未找到“{0}”相关条目", [filterQuery]) : t("此目录暂无文件或子目录"));
        }
    }

    private verticalTreeItemMatches(item: TAbstractFile, query: string): boolean {
        if (filterNameMatches(item.name, query)) {
            return true;
        }
        if (!(item instanceof TFolder)) {
            return false;
        }
        return item.children
            .filter(child => !this.plugin.isHiddenByPattern(child.path))
            .some(child => this.verticalTreeItemMatches(child, query));
    }

    private getItemGroups(children: TAbstractFile[]): ItemGroup[] {
        const property = this.plugin.settings.groupProperty.trim();
        if (!this.plugin.settings.groupItems || !property) {
            return [{ key: "", label: "", items: children, isArchive: false, hasFolderNote: false }];
        }

        // Keep folder notes outside the regular grouping pipeline. This makes
        // them first even when another group is pinned by the user.
        const folderNoteItems = children.filter(child => {
            const parent = child.parent;
            return child instanceof TFile && Boolean(parent && this.isFolderNote(child, parent));
        });
        const groupableChildren = children.filter(child => !folderNoteItems.includes(child));
        const groupValues = groupableChildren.map(child => {
            const values = this.getItemPropertyValues(child, property, true);
            return values.length > 0 ? values : null;
        });
        if (!groupValues.some(values => values !== null)) {
            return [{ key: "", label: "", items: children, isArchive: false, hasFolderNote: false }];
        }

        const archiveNames = new Set(this.plugin.settings.groupArchiveNames
            .map(name => name.trim().toLocaleLowerCase())
            .filter(Boolean));
        const grouped = new Map<string, TAbstractFile[]>();
        const archiveGroups = new Set<string>();
        groupableChildren.forEach((child, index) => {
            const values = groupValues[index];
            const isArchive = values !== null && values.some(value => archiveNames.has(value.toLocaleLowerCase()));
            const groupKey = isArchive ? ARCHIVE_GROUP_KEY : values?.[0] ?? t("其他");
            const items = grouped.get(groupKey) ?? [];
            items.push(child);
            grouped.set(groupKey, items);
            if (isArchive) {
                archiveGroups.add(groupKey);
            }
        });
        const pinnedGroups = new Set(this.plugin.settings.pinnedGroups);
        const groups = [...grouped.entries()]
            .map(([key, items]) => ({
                key,
                label: key === ARCHIVE_GROUP_KEY ? t("归档") : key,
                items,
                isArchive: archiveGroups.has(key),
                hasFolderNote: false
            }))
            .sort((a, b) => {
                // Keep the fallback group below every explicitly named group
                // and keep archive at the very bottom. These two positions
                // are semantic and must not be affected by pinnedGroups.
                const position = (group: ItemGroup): number => group.isArchive
                    ? 2
                    : group.key === t("其他") ? 1 : 0;
                const positionDifference = position(a) - position(b);
                if (positionDifference) {
                    return positionDifference;
                }
                const pinDifference = Number(pinnedGroups.has(b.key)) - Number(pinnedGroups.has(a.key));
                if (pinDifference) {
                    return pinDifference;
                }
                const nameDifference = compareNames({ name: a.label }, { name: b.label });
                return this.plugin.settings.groupSortDirection === "asc" ? nameDifference : -nameDifference;
            });
        if (folderNoteItems.length === 0) {
            return groups;
        }
        return [
            {
                key: "",
                label: "",
                items: folderNoteItems,
                isArchive: false,
                hasFolderNote: true
            },
            ...groups
        ];
    }

    private getItemGroupStateKey(groupPath: string, groupKey: string): string {
        return `${groupPath}\u0000${groupKey}`;
    }

    private isItemGroupExpanded(group: ItemGroup, groupPath: string): boolean {
        return !group.isArchive || this.expandedArchiveGroups.has(this.getItemGroupStateKey(groupPath, group.key));
    }

    private toggleItemGroup(group: ItemGroup, groupPath: string): void {
        if (!group.isArchive) {
            return;
        }
        const stateKey = this.getItemGroupStateKey(groupPath, group.key);
        if (this.expandedArchiveGroups.has(stateKey)) {
            this.expandedArchiveGroups.delete(stateKey);
        } else {
            this.expandedArchiveGroups.add(stateKey);
        }
        this.renderColumns();
    }

    private addItemGroupHeader(list: HTMLElement, group: ItemGroup, columnIndex: number, groupPath: string): void {
        const header = list.createDiv("fcn-item-group-header");
        this.setRainbowIndex(header, `${groupPath}\u0000${group.key}`);
        header.dataset.fcnRow = "group";
        header.dataset.fcnColumn = String(columnIndex);
        header.dataset.fcnGroup = group.key;
        header.dataset.fcnGroupPath = groupPath;
        header.setAttribute("role", group.isArchive ? "button" : "heading");
        const title = header.createSpan({ text: group.label, cls: "fcn-item-group-title" });
        if (group.isArchive) {
            const toggle = header.createSpan("fcn-item-group-toggle");
            const expanded = this.isItemGroupExpanded(group, groupPath);
            setIcon(toggle, expanded ? "chevron-down" : "chevron-right");
            header.addClass("is-expandable");
            header.toggleClass("is-collapsed", !expanded);
            header.setAttribute("aria-expanded", String(expanded));
            header.addEventListener("click", () => this.toggleItemGroup(group, groupPath));
        }
        header.createSpan({ text: String(group.items.length), cls: "fcn-item-group-count" });
        if (this.plugin.isGroupPinned(group.key)) {
            const icon = header.createSpan("fcn-item-group-pin");
            setIcon(icon, "pin");
            title.setAttribute("title", t("已置顶分组"));
        }
        this.enableGroupDropTarget(header, group.key);
        header.addEventListener("contextmenu", event => {
            event.preventDefault();
            this.showGroupContextMenu(group.key, group.label, header, event);
        });
    }

    /** Make a group header a drop target for assigning the configured group property. */
    private enableGroupDropTarget(header: HTMLElement, groupKey: string): void {
        header.addEventListener("dragover", event => {
            const items = this.getDraggedItems();
            if (!this.canAssignItemsToGroup(items, groupKey)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            header.addClass("is-group-drop-target");
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "move";
            }
        });
        header.addEventListener("dragleave", event => {
            if (event.relatedTarget instanceof Node && header.contains(event.relatedTarget)) {
                return;
            }
            header.removeClass("is-group-drop-target");
        });
        header.addEventListener("drop", event => {
            const items = this.getDraggedItems();
            if (!this.canAssignItemsToGroup(items, groupKey)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            header.removeClass("is-group-drop-target");
            this.clearItemDragState();
            void this.assignItemsToGroup(items, groupKey);
        });
    }

    private getGroupPropertyFile(item: TAbstractFile): TFile | null {
        if (item instanceof TFile) {
            return item.extension.toLocaleLowerCase() === "md" ? item : null;
        }
        return item instanceof TFolder ? this.getFolderNote(item, true) : null;
    }

    private canAssignItemsToGroup(items: TAbstractFile[], groupKey: string): boolean {
        return Boolean(this.plugin.settings.groupItems && this.plugin.settings.groupProperty.trim() && groupKey) &&
            items.length > 0 && items.every(item => Boolean(this.getGroupPropertyFile(item)));
    }

    private getGroupOptionsForItems(items: TAbstractFile[]): GroupOption[] {
        if (!this.plugin.settings.groupItems || !this.plugin.settings.groupProperty.trim()) {
            return [];
        }
        const parent = items[0]?.parent;
        if (!parent || items.some(item => item.parent?.path !== parent.path)) {
            return [];
        }
        const groups = this.getItemGroups(
            [...parent.children].sort((left, right) => this.compareItems(left, right, parent))
        ).filter(group => Boolean(group.key));
        const options = groups.map(group => ({
            key: group.key,
            label: group.label,
            isArchive: group.isArchive
        }));
        const existingKeys = new Set(options.map(option => option.key));
        if (!existingKeys.has(t("其他"))) {
            options.push({ key: t("其他"), label: t("其他"), isArchive: false });
        }
        if (!existingKeys.has(ARCHIVE_GROUP_KEY) && this.plugin.settings.groupArchiveNames.some(name => name.trim())) {
            options.push({ key: ARCHIVE_GROUP_KEY, label: t("归档"), isArchive: true });
        }
        return options;
    }

    private addSetGroupMenuItem(menu: Menu, items: TAbstractFile[]): void {
        if (!this.plugin.settings.groupItems || !this.plugin.settings.groupProperty.trim()) {
            return;
        }
        if (!items.every(item => Boolean(this.getGroupPropertyFile(item)))) {
            return;
        }
        const options = this.getGroupOptionsForItems(items);
        if (options.length === 0) {
            return;
        }
        menu.addItem(item => item
            .setSection("action")
            .setTitle(t("设置分组…"))
            .setIcon("layers-2")
            .onClick(() => this.openGroupDestinationModal(items, options)));
    }

    private openGroupDestinationModal(items: TAbstractFile[], options: GroupOption[]): void {
        new GroupDestinationModal(
            this.plugin.app,
            options,
            group => this.assignItemsToGroup(items, group.key)
        ).open();
    }

    /**
     * Assigns a group while preserving unrelated list values. Archive values
     * are mutually exclusive with the active grouping value: moving out of
     * archive removes every configured archive marker and puts the selected
     * group first; moving into archive puts the configured archive marker
     * first so the grouping resolver always treats it as archived.
     */
    private async assignItemsToGroup(items: TAbstractFile[], groupKey: string): Promise<void> {
        const property = this.plugin.settings.groupProperty.trim();
        if (!property || !this.plugin.settings.groupItems || !groupKey) {
            new Notice(t("请先在设置中开启分组并填写分组属性。"), 3000);
            return;
        }
        const targets = items
            .map(item => ({ item, file: this.getGroupPropertyFile(item) }))
            .filter((target): target is { item: TAbstractFile; file: TFile } => Boolean(target.file));
        if (targets.length === 0) {
            new Notice(t("只能为 Markdown 笔记或已有文件夹笔记设置分组。"), 3500);
            return;
        }

        const archiveNames = new Set(this.plugin.settings.groupArchiveNames
            .map(name => name.trim().toLocaleLowerCase())
            .filter(Boolean));
        const archiveValue = this.plugin.settings.groupArchiveNames.find(name => name.trim())?.trim() ?? "archive";
        let updatedCount = 0;
        let failedCount = items.length - targets.length;
        for (const target of targets) {
            try {
                await this.plugin.app.fileManager.processFrontMatter(target.file, frontmatter => {
                    const existingValues = this.getGroupMetadataValues(frontmatter[property]);
                    const withoutArchive = existingValues.filter(value => !archiveNames.has(value.toLocaleLowerCase()));
                    const nextValues = groupKey === ARCHIVE_GROUP_KEY
                        ? [archiveValue, ...withoutArchive.filter(value => value !== archiveValue)]
                        : [groupKey, ...withoutArchive.filter(value => value !== groupKey)];
                    frontmatter[property] = nextValues;
                });
                updatedCount += 1;
            } catch (error) {
                failedCount += 1;
                console.error("Folder Column Navigator: group property update failed", target.file.path, error);
            }
        }
        if (updatedCount > 0) {
            this.clearItemSelection();
            this.refresh();
        }
        if (failedCount > 0) {
            new Notice(t("已设置 {0} 个项目，{1} 个项目无法写入分组属性。", [updatedCount, failedCount]), 4500);
        } else {
            new Notice(t("已将 {0} 个项目设置为“{1}”。", [updatedCount, groupKey === ARCHIVE_GROUP_KEY ? t("归档") : groupKey]), 2500);
        }
    }

    private addSpecialListItem(
        list: HTMLElement,
        columnIndex: number,
        name: string,
        iconName: string,
        onClick: () => void
    ): void {
        const row = list.createDiv("fcn-file-item fcn-special-item");
        this.setRowMetadata(row, columnIndex, 0, "special", "");
        row.setAttribute("tabindex", "0");
        const icon = row.createSpan("fcn-item-icon");
        setIcon(icon, iconName);
        row.createSpan({ text: name, cls: "fcn-item-name" });
        row.addEventListener("click", onClick);
    }

    private addFolderListItem(
        list: HTMLElement,
        folder: TFolder,
        columnIndex: number,
        itemIndex: number,
        parentPath = folder.parent?.path ?? ROOT_PATH,
        treeDepth = 0
    ): void {
        const row = list.createDiv("fcn-file-item fcn-file-tree-item");
        this.setRowMetadata(row, columnIndex, itemIndex, "folder", folder.path);
        this.setRainbowIndex(row, folder.path);
        row.dataset.fcnParentPath = parentPath;
        if (treeDepth > 0) {
            row.addClass("fcn-vertical-tree-item");
            row.setCssProps({ "--fcn-tree-indent": `${treeDepth * 18}px` });
        }
        row.toggleClass("is-selected", this.isFolderSelected(folder.path, columnIndex));
        row.toggleClass("is-multi-selected", this.selectedItemPaths.has(folder.path));
        row.setAttribute("aria-selected", String(this.selectedItemPaths.has(folder.path)));
        row.setAttribute("tabindex", "0");
        const isVerticalTreeFolder = this.isVerticalTreeColumn(columnIndex);
        const isExpanded = isVerticalTreeFolder
            ? this.verticalTreeExpandedPaths.has(folder.path)
            : this.columnPaths[columnIndex + 1] === folder.path;
        row.toggleClass("fcn-folder-expanded", isExpanded);
        row.toggleClass("fcn-folder-collapsed", !isExpanded);
        row.setAttribute("aria-expanded", String(isExpanded));
        const iconName = isVerticalTreeFolder
            ? this.getVerticalTreeFolderIcon(folder)
            : this.getFolderStateIcon(folder, columnIndex);
        this.createItemIcon(row, iconName);
        const folderNote = this.getFolderNote(folder);
        this.createItemContent(row, this.getItemDisplayName(folder, folder.name, this.plugin.settings.useFolderTreePropertyNames), folderNote ? this.getFrontmatterDetail(
            folderNote,
            this.plugin.settings.folderNoteMetadataKeys
        ) : null);
        this.bindHoverPreview(
            row,
            this.plugin.settings.hoverPreviewFolderNotes ? this.getFolderNote(folder, true) : null
        );
        if (this.plugin.settings.showItemMetadata) {
            const visibleChildCount = folder.children.filter(child => !this.plugin.isHiddenByPattern(child.path)).length;
            row.createSpan({ text: `${visibleChildCount}`, cls: "fcn-item-meta" });
        }
        this.enableItemDragging(row, folder);
        const parent = this.plugin.getFolder(parentPath) ?? folder.parent;
        if (parent) {
            this.enableItemReorderDropTarget(row, folder, parent, true);
        }
        row.addEventListener("click", event => {
            if (this.handleItemSelectionClick(row, folder, event)) {
                return;
            }
            this.activateFolder(folder, columnIndex);
        });
        row.addEventListener("contextmenu", event => {
            event.preventDefault();
            this.prepareContextSelection(row, folder);
            this.markKeyboardSelection(row);
            row.focus();
            const selectedItems = this.getSelectedItems();
            if (selectedItems.length > 1) {
                this.showBatchContextMenu(selectedItems, row, event);
            } else {
                this.showFolderContextMenu(folder, row, event, columnIndex);
            }
        });
    }

    /** Mouse click and Enter share activation rules; ArrowRight remains explicit expansion. */
    private activateFolder(folder: TFolder, columnIndex: number): void {
        if (this.plugin.settings.openFoldersInCurrentColumn &&
            columnIndex + 1 >= this.plugin.settings.currentColumnStart) {
            this.columnPaths = [...this.columnPaths.slice(0, columnIndex), folder.path];
            this.activeColumnIndex = columnIndex;
            this.selectedFilePath = null;
            this.refresh();
            // Select the first real entry without opening it or moving the viewport.
            this.focusFirstColumnItem(columnIndex, false);
            return;
        }
        if (!this.isVerticalTreeColumn(columnIndex) && !this.willOpenIntoVerticalTree(columnIndex)) {
            this.openFolderColumn(folder.path, columnIndex, false, false);
            // Activation selects the new column's first real row, while its
            // optional horizontal alignment remains controlled by the setting.
            this.focusFirstColumnItem(columnIndex + 1, false);
            this.alignColumnsAfterActivation(columnIndex);
            return;
        }
        this.toggleVerticalTreeFolder(folder.path, columnIndex, false);
    }

    private toggleVerticalTreeFolder(path: string, columnIndex: number, revealFocus = true): void {
        if (this.verticalTreeExpandedPaths.has(path)) {
            this.removeVerticalTreeExpansion(path);
            const pathIndex = this.columnPaths.indexOf(path);
            this.columnPaths = pathIndex >= columnIndex + 1
                ? this.columnPaths.slice(0, pathIndex + 1)
                : this.getVerticalTreeFocusPaths(path, columnIndex);
        } else {
            if (this.plugin.settings.verticalTreeCollapseSiblings) {
                this.collapseVerticalTreeSiblings(path);
            }
            this.verticalTreeExpandedPaths.add(path);
            this.columnPaths = this.getVerticalTreeFocusPaths(path, columnIndex);
        }
        this.selectedFilePath = null;
        this.activeColumnIndex = columnIndex;
        this.refresh();
        this.focusFolderPath(path, columnIndex, revealFocus);
    }

    /** Used only by click/Enter activation, never up/down folder preview.
     * "Keep" describes the number of columns retained before the clicked one,
     * not filesystem ancestry (same-column browsing may have skipped ancestors). */
    private alignColumnsAfterActivation(columnIndex: number): void {
        const mode = this.plugin.settings.columnClickAlignment;
        if (mode === "none") return;
        const offset = mode === "keep-one" ? -1 : mode === "keep-two" ? -2 :
            mode === "next-left" || mode === "next-right" ? 1 : 0;
        const targetIndex = Math.max(0, columnIndex + offset);
        const target = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${targetIndex}"]`);
        if (!target) return;
        const viewport = this.columnsEl.getBoundingClientRect();
        const rect = target.getBoundingClientRect();
        const viewportLeft = viewport.left + this.columnsEl.clientLeft;
        const delta = mode === "next-right" ? rect.right - viewportLeft - this.columnsEl.clientWidth : rect.left - viewportLeft;
        // Only the file-list viewport scrolls, so side navigation stays fixed.
        this.columnsEl.scrollTo({ left: Math.max(0, this.columnsEl.scrollLeft + delta), behavior: "smooth" });
    }

    private removeVerticalTreeExpansion(path: string): void {
        this.verticalTreeExpandedPaths.delete(path);
        const prefix = `${path}/`;
        [...this.verticalTreeExpandedPaths]
            .filter(expandedPath => expandedPath.startsWith(prefix))
            .forEach(expandedPath => this.verticalTreeExpandedPaths.delete(expandedPath));
    }

    private collapseVerticalTreeSiblings(path: string): void {
        const folder = this.plugin.getFolder(path);
        const parent = folder?.parent;
        if (!parent) {
            return;
        }
        parent.children
            .filter((child): child is TFolder => child instanceof TFolder && child.path !== path)
            .forEach(sibling => this.removeVerticalTreeExpansion(sibling.path));
    }

    private getVerticalTreeFocusPaths(path: string, columnIndex: number): string[] {
        const rootPath = this.columnPaths[columnIndex];
        if (!rootPath) {
            return [...this.columnPaths.slice(0, columnIndex + 1), path];
        }
        const branch = this.buildFolderChain(rootPath, path);
        return branch[0] === rootPath
            ? [...this.columnPaths.slice(0, columnIndex), ...branch]
            : [...this.columnPaths.slice(0, columnIndex + 1), path];
    }

    private addFileListItem(
        list: HTMLElement,
        file: TFile,
        columnIndex: number,
        itemIndex: number,
        isFolderNote: boolean,
        parentPath = file.parent?.path ?? ROOT_PATH,
        treeDepth = 0
    ): void {
        const row = list.createDiv("fcn-file-item fcn-file-tree-item");
        this.setRowMetadata(row, columnIndex, itemIndex, "file", file.path);
        row.dataset.fcnParentPath = parentPath;
        if (treeDepth > 0) {
            row.addClass("fcn-vertical-tree-item");
            row.setCssProps({ "--fcn-tree-indent": `${treeDepth * 18}px` });
        }
        row.toggleClass("is-selected", file.path === this.selectedFilePath);
        row.toggleClass("is-multi-selected", this.selectedItemPaths.has(file.path));
        row.setAttribute("aria-selected", String(this.selectedItemPaths.has(file.path)));
        row.setAttribute("tabindex", "0");
        const iconName = isFolderNote ? this.getFolderNoteIcon() : this.getFileIcon(file);
        this.createItemIcon(row, iconName);
        if (this.plugin.settings.alignFileTreeNames && this.plugin.settings.folderIconStyle !== "none" && !iconName) {
            row.createSpan("fcn-item-icon fcn-item-icon-placeholder");
        }
        this.createItemContent(row, this.getItemDisplayName(file, this.getFileDisplayName(file), this.plugin.settings.useFilePropertyNames), this.getFileDetail(file));
        this.bindHoverPreview(row, file);
        if (this.plugin.settings.showItemMetadata) {
            row.createSpan({ text: file.extension.toUpperCase(), cls: "fcn-item-meta" });
        }
        this.enableItemDragging(row, file);
        const parent = this.plugin.getFolder(parentPath) ?? file.parent;
        if (parent) {
            this.enableItemReorderDropTarget(row, file, parent, false);
        }
        row.addEventListener("click", event => {
            if (this.handleItemSelectionClick(row, file, event)) {
                return;
            }
            // A file cannot own the column to its right. When it replaces an
            // opened sibling folder, remove that folder's child column so the
            // folder loses both its selection state and expanded content.
            this.collapseColumnsAfterNonFolderFocus(columnIndex, parentPath);
            this.selectedFilePath = file.path;
            this.activeColumnIndex = columnIndex;
            this.renderColumns();
            void this.openFile(file, false, false);
        });
        row.addEventListener("contextmenu", event => {
            event.preventDefault();
            this.prepareContextSelection(row, file);
            this.markKeyboardSelection(row);
            row.focus();
            const selectedItems = this.getSelectedItems();
            if (selectedItems.length > 1) {
                this.showBatchContextMenu(selectedItems, row, event);
            } else {
                this.showFileContextMenu(file, row, event);
            }
        });
    }

    private handleItemSelectionClick(row: HTMLElement, item: TAbstractFile, event: MouseEvent): boolean {
        const isToggle = event.metaKey || event.ctrlKey;
        if (event.shiftKey) {
            event.preventDefault();
            this.clearOpenedFileSelectionHighlight();
            this.selectRangeTo(row, item);
            row.focus();
            this.markKeyboardSelection(row);
            return true;
        }
        if (isToggle) {
            event.preventDefault();
            this.clearOpenedFileSelectionHighlight();
            this.toggleItemSelection(item);
            this.updateSelectionClasses();
            row.focus();
            this.markKeyboardSelection(row);
            return true;
        }
        this.replaceSelection(item);
        this.updateSelectionClasses();
        return false;
    }

    private replaceSelection(item: TAbstractFile): void {
        this.selectedItemPaths.clear();
        this.selectedItemPaths.add(item.path);
        this.selectionParentPath = item.parent?.path ?? null;
        this.selectionAnchorPath = item.path;
    }

    private clearItemSelection(): void {
        this.selectedItemPaths.clear();
        this.selectionParentPath = null;
        this.selectionAnchorPath = null;
        this.updateSelectionClasses();
    }

    private clearOpenedFileSelectionHighlight(): void {
        this.selectedFilePath = null;
        this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-kind="file"].is-selected')
            .forEach(row => row.removeClass("is-selected"));
    }

    private toggleItemSelection(item: TAbstractFile): void {
        const parentPath = item.parent?.path ?? null;
        if (!parentPath || this.selectionParentPath !== parentPath) {
            this.replaceSelection(item);
            return;
        }
        if (this.selectedItemPaths.has(item.path)) {
            this.selectedItemPaths.delete(item.path);
            if (this.selectionAnchorPath === item.path) {
                this.selectionAnchorPath = this.selectedItemPaths.values().next().value ?? null;
            }
            if (this.selectedItemPaths.size === 0) {
                this.selectionParentPath = null;
                this.selectionAnchorPath = null;
            }
            return;
        }
        this.selectedItemPaths.add(item.path);
        this.selectionAnchorPath = item.path;
    }

    private selectRangeTo(row: HTMLElement, item: TAbstractFile): void {
        const parentPath = item.parent?.path ?? null;
        if (!parentPath || this.selectionParentPath !== parentPath || !this.selectionAnchorPath) {
            this.replaceSelection(item);
            this.updateSelectionClasses();
            return;
        }
        const rows = this.getSelectableSiblingRows(parentPath, row.dataset.fcnColumn);
        const anchorIndex = rows.findIndex(candidate => candidate.dataset.fcnPath === this.selectionAnchorPath);
        const targetIndex = rows.indexOf(row);
        if (anchorIndex < 0 || targetIndex < 0) {
            this.replaceSelection(item);
            this.updateSelectionClasses();
            return;
        }
        this.selectedItemPaths.clear();
        rows.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1)
            .forEach(candidate => {
                const path = candidate.dataset.fcnPath;
                if (path) {
                    this.selectedItemPaths.add(path);
                }
            });
        this.updateSelectionClasses();
    }

    private getSelectableSiblingRows(parentPath: string, columnIndex?: string): HTMLElement[] {
        return Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="column"]'))
            .filter(row => row.dataset.fcnKind === "file" || row.dataset.fcnKind === "folder")
            .filter(row => row.dataset.fcnParentPath === parentPath)
            .filter(row => columnIndex === undefined || row.dataset.fcnColumn === columnIndex);
    }

    private updateSelectionClasses(): void {
        this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="column"]').forEach(row => {
            const selected = Boolean(row.dataset.fcnPath && this.selectedItemPaths.has(row.dataset.fcnPath));
            row.toggleClass("is-multi-selected", selected);
            row.setAttribute("aria-selected", String(selected));
        });
    }

    private prepareContextSelection(row: HTMLElement, item: TAbstractFile): void {
        if (!this.selectedItemPaths.has(item.path)) {
            this.clearOpenedFileSelectionHighlight();
            this.replaceSelection(item);
            this.updateSelectionClasses();
        }
        this.selectionAnchorPath = item.path;
        row.addClass("is-multi-selected");
    }

    private getSelectedItems(): TAbstractFile[] {
        const parent = this.selectionParentPath ? this.plugin.getFolder(this.selectionParentPath) : null;
        if (!parent) {
            return [];
        }
        return [...parent.children]
            .filter(item => this.selectedItemPaths.has(item.path))
            .sort((left, right) => this.compareItems(left, right, parent));
    }

    private createItemContent(parent: HTMLElement, name: string, detail: string | null): void {
        parent.toggleClass("has-item-detail", Boolean(detail));
        const content = parent.createDiv("fcn-item-content");
        content.createSpan({ text: name, cls: "fcn-item-name" });
        if (detail) {
            content.createSpan({ text: detail, cls: "fcn-item-detail" });
        }
    }

    private bindHoverPreview(row: HTMLElement, file: TFile | null): void {
        // Skip both the native popover and the Markdown fallback for large binary documents.
        if (!this.plugin.settings.enableHoverPreview || !file || ["pdf", "epub"].includes(file.extension.toLowerCase())) {
            return;
        }
        row.addEventListener("mouseenter", event => this.scheduleHoverPreview(row, file, event as MouseEvent));
        row.addEventListener("mouseleave", () => this.scheduleHoverPreviewClose());
        row.addEventListener("pointerdown", () => this.closeHoverPreview());
    }

    private scheduleHoverPreview(row: HTMLElement, file: TFile, event: MouseEvent): void {
        // Crossing a sibling on the way to the preview must not destroy it.
        // Replace the current preview only after a deliberate hover delay.
        if (this.hoverPreviewTimer !== null) {
            window.clearTimeout(this.hoverPreviewTimer);
            this.hoverPreviewTimer = null;
        }
        if (this.hoverPreviewCloseTimer !== null) {
            window.clearTimeout(this.hoverPreviewCloseTimer);
            this.hoverPreviewCloseTimer = null;
        }
        // Re-entering the same file must keep both rendered content and its
        // scroll position. A detached native popover is not reusable.
        if (this.hoverPreviewFilePath === file.path && (
            this.hoverParent.hoverPopover?.hoverEl.isConnected ||
            this.hoverPreviewFallbackTimer !== null
        )) {
            return;
        }
        let token = this.hoverPreviewToken;
        this.hoverPreviewTimer = window.setTimeout(() => {
            this.hoverPreviewTimer = null;
            if (token !== this.hoverPreviewToken || !row.matches(":hover") ||
                this.hoverParent.hoverPopover?.hoverEl.matches(":hover")) {
                return;
            }
            this.closeHoverPreview();
            token = this.hoverPreviewToken;
            this.hoverPreviewFilePath = file.path;
            this.plugin.app.workspace.trigger("hover-link", {
                event,
                source: "folder-column-navigator",
                hoverParent: this.hoverParent,
                targetEl: row,
                linktext: file.path,
                sourcePath: file.path
            });
            this.hoverPreviewFallbackTimer = window.setTimeout(() => {
                this.hoverPreviewFallbackTimer = null;
                const nativePopover = this.hoverParent.hoverPopover;
                if (token === this.hoverPreviewToken && nativePopover) {
                    this.bindPreviewPointerRetention(nativePopover);
                }
                if (token === this.hoverPreviewToken && row.matches(":hover") && !this.hoverParent.hoverPopover) {
                    void this.openHoverPreview(row, file, token);
                }
            }, 120);
        }, this.plugin.settings.hoverPreviewDelayMs);
    }

    private closeHoverPreview(): void {
        this.hoverPreviewToken += 1;
        this.hoverPreviewFilePath = null;
        if (this.hoverPreviewTimer !== null) {
            window.clearTimeout(this.hoverPreviewTimer);
            this.hoverPreviewTimer = null;
        }
        if (this.hoverPreviewFallbackTimer !== null) {
            window.clearTimeout(this.hoverPreviewFallbackTimer);
            this.hoverPreviewFallbackTimer = null;
        }
        if (this.hoverPreviewCloseTimer !== null) {
            window.clearTimeout(this.hoverPreviewCloseTimer);
            this.hoverPreviewCloseTimer = null;
        }
        this.hoverPopover?.unload();
        this.hoverPopover = null;
        if (this.hoverParent.hoverPopover) {
            this.hoverParent.hoverPopover.unload();
        }
        this.hoverParent.hoverPopover = null;
    }

    private scheduleHoverPreviewClose(): void {
        if (this.hoverPreviewCloseTimer !== null) {
            return;
        }
        this.hoverPreviewCloseTimer = window.setTimeout(() => {
            this.hoverPreviewCloseTimer = null;
            const popover = this.hoverParent.hoverPopover;
            if (popover?.hoverEl.matches(":hover")) {
                return;
            }
            this.closeHoverPreview();
        }, HOVER_PREVIEW_CLOSE_DELAY_MS);
    }

    private async openHoverPreview(row: HTMLElement, file: TFile, token: number): Promise<void> {
        this.hoverPopover?.unload();
        const popover = new HoverPopover(this.hoverParent, row, 0);
        this.hoverPopover = popover;
        this.hoverParent.hoverPopover = popover;
        popover.load();
        this.bindPreviewPointerRetention(popover);
        const content = popover.hoverEl.createDiv("fcn-hover-preview-content");
        try {
            const markdown = await this.plugin.app.vault.cachedRead(file);
            if (token !== this.hoverPreviewToken || this.hoverPopover !== popover) {
                popover.unload();
                return;
            }
            await MarkdownRenderer.render(this.plugin.app, markdown, content, file.path, popover);
        } catch {
            if (token === this.hoverPreviewToken && this.hoverPopover === popover) {
                content.setText(t("无法预览此文件。"));
            }
        }
    }

    /** Apply the same transfer protection to native and fallback previews. */
    private bindPreviewPointerRetention(popover: HoverPopover): void {
        popover.hoverEl.addEventListener("mouseenter", () => {
            if (this.hoverPreviewTimer !== null) {
                window.clearTimeout(this.hoverPreviewTimer);
                this.hoverPreviewTimer = null;
            }
            if (this.hoverPreviewCloseTimer !== null) {
                window.clearTimeout(this.hoverPreviewCloseTimer);
                this.hoverPreviewCloseTimer = null;
            }
        });
        popover.hoverEl.addEventListener("mouseleave", () => this.scheduleHoverPreviewClose());
    }

    private showBatchContextMenu(items: TAbstractFile[], origin: HTMLElement, event?: MouseEvent): void {
        const parent = items[0]?.parent;
        if (!parent || items.some(item => item.parent?.path !== parent.path)) {
            return;
        }
        const menu = this.createContextMenu(parent, origin, event);
        menu.addItem(item => item
            .setSection("action")
            .setTitle(t("移动 {0} 个项目到…", [items.length]))
            .setIcon("folder-input")
            .onClick(() => this.promptBatchMove(items)));
        this.addSetGroupMenuItem(menu, items);
        const markdownFiles = items.filter(
            (item): item is TFile => item instanceof TFile && item.extension.toLocaleLowerCase() === "md"
        );
        if (markdownFiles.length === items.length) {
            menu.addItem(item => item
                .setSection("action")
                .setTitle(t("批量设置属性"))
                .setIcon("list-plus")
                .onClick(() => this.promptBatchSetProperty(markdownFiles)));
        }
        menu.addItem(item => item
            .setSection("action")
            .setTitle(t("在当前目录新建文件夹"))
            .setIcon("folder-plus")
            .onClick(() => this.promptCreateFolder(parent)));
        menu.addSeparator();
        menu.addItem(item => item
            .setSection("danger")
            .setTitle(t("删除 {0} 个项目", [items.length]))
            .setIcon("trash-2")
            .setWarning(true)
            .onClick(() => this.confirmBatchDelete(items)));
        this.showContextMenu(menu, origin, event);
    }

    private showFileContextMenu(file: TFile, origin: HTMLElement, event?: MouseEvent): void {
        const menu = this.createContextMenu(file, origin, event);
        menu.addItem(item => item.setSection("open").setTitle(t("打开")).setIcon("file").onClick(() => void this.openFile(file)));
        menu.addItem(item => item.setSection("open").setTitle(t("在新标签页打开")).setIcon("file-plus").onClick(() => void this.openFileInNewTab(file)));
        menu.addSeparator();
        menu.addItem(item => item.setSection("action").setTitle(t("重命名")).setIcon("edit-3").onClick(() => this.promptRename(file)));
        menu.addItem(item => item.setSection("action").setTitle(t("移动到…")).setIcon("folder-input").onClick(() => this.promptMove(file)));
        this.addSetGroupMenuItem(menu, [file]);
        menu.addSeparator();
        menu.addItem(item => item.setSection("danger").setTitle(t("删除")).setIcon("trash-2").setWarning(true).onClick(() => void this.deleteItem(file)));
        this.addExtensionMenuItems(menu, file);
        this.showContextMenu(menu, origin, event);
    }

    private showGroupContextMenu(groupKey: string, groupLabel: string, origin: HTMLElement, event?: MouseEvent): void {
        const menu = this.createContextMenu(this.plugin.app.vault.getRoot(), origin, event);
        menu.addItem(item => item
            .setSection("action")
            .setTitle(this.plugin.isGroupPinned(groupKey) ? t("取消置顶分组") : t("置顶分组"))
            .setIcon(this.plugin.isGroupPinned(groupKey) ? "pin-off" : "pin")
            .onClick(() => void this.plugin.toggleGroupPinned(groupKey)));
        menu.addItem(item => item
            .setSection("action")
            .setTitle(t("分组：{0}", [groupLabel]))
            .setDisabled(true));
        this.showContextMenu(menu, origin, event);
    }

    private showFolderContextMenu(folder: TFolder, origin: HTMLElement, event?: MouseEvent, columnIndex?: number): void {
        const menu = this.createContextMenu(folder, origin, event);
        if (columnIndex !== undefined) {
            menu.addItem(item => item.setSection("open").setTitle(t("打开目录")).setIcon("folder-open").onClick(() => this.openFolderColumn(folder.path, columnIndex)));
        }
        menu.addItem(item => item.setSection("action-primary").setTitle(t("新建笔记")).setIcon("file-plus").onClick(() => this.promptCreateNote(folder)));
        menu.addItem(item => item
            .setSection("action-primary")
            .setTitle(t("创建文件夹笔记"))
            .setIcon("bookmark-plus")
            .onClick(() => void this.createFolderNote(folder)));
        menu.addItem(item => item.setSection("action-primary").setTitle(t("新建子文件夹")).setIcon("folder-plus").onClick(() => this.promptCreateFolder(folder)));
        menu.addItem(item => item.setSection("action-primary").setTitle(t("新建白板")).setIcon("layout-dashboard").onClick(() => this.promptCreateCanvas(folder)));
        menu.addItem(item => item.setSection("action-primary").setTitle(t("新建数据库")).setIcon("table-properties").onClick(() => this.promptCreateBase(folder)));
        this.addSetGroupMenuItem(menu, [folder]);
        if (folder.path !== ROOT_PATH && !this.plugin.settings.customFolders.includes(folder.path)) {
            menu.addItem(item => item
                .setSection("action")
                .setTitle(t("添加到一级目录中"))
                .setIcon("list-plus")
                .onClick(() => void this.plugin.addCustomFolder(folder.path)));
        }
        if (folder.parent) {
            menu.addSeparator();
            menu.addItem(item => item.setSection("action").setTitle(t("重命名")).setIcon("edit-3").onClick(() => this.promptRename(folder)));
            menu.addItem(item => item.setSection("action").setTitle(t("移动到…")).setIcon("folder-input").onClick(() => this.promptMove(folder)));
            menu.addSeparator();
            menu.addItem(item => item
                .setSection("danger")
                .setTitle(t("删除目录"))
                .setIcon("trash-2")
                .setWarning(true)
                .onClick(() => void this.deleteItem(folder)));
        }
        this.addExtensionMenuItems(menu, folder);
        this.showContextMenu(menu, origin, event);
    }

    private createContextMenu(_item: TAbstractFile, _origin: HTMLElement, _event?: MouseEvent): Menu {
        this.closeContextMenu(false);
        return new Menu().setUseNativeMenu(false);
    }

    private addExtensionMenuItems(menu: Menu, item: TAbstractFile): void {
        if (this.plugin.settings.showExtensionMenuItems) {
            this.plugin.app.workspace.trigger("file-menu", menu, item, "folder-column-navigator");
        }
    }

    private showContextMenu(menu: Menu, origin: HTMLElement, event?: MouseEvent): void {
        this.contextMenu = menu;
        this.contextMenuOrigin = origin;
        // A menu is rendered in a document-level portal. Record the existing
        // menus before opening ours so the themed/keyboard-enabled element is
        // always this menu, not an unrelated menu already on screen.
        this.contextMenuExistingElements = new Set(Array.from(document.querySelectorAll<HTMLElement>(".menu")));
        this.contextMenuFilter = "";
        this.contextMenuActiveIndex = 0;
        this.configureContextMenuKeyboard(menu);
        menu.onHide(() => {
            if (this.contextMenu !== menu) {
                return;
            }
            const focusTarget = this.contextMenuOrigin;
            this.clearContextMenuState();
            focusTarget?.focus();
        });
        if (event) {
            menu.showAtMouseEvent(event);
        } else {
            const rect = origin.getBoundingClientRect();
            menu.showAtPosition({ x: rect.left + 8, y: rect.bottom, width: rect.width });
        }
        window.requestAnimationFrame(() => this.initializeContextMenuKeyboard(menu));
    }

    private initializeContextMenuKeyboard(menu: Menu, attempt = 0): void {
        if (this.contextMenu !== menu) {
            return;
        }
        const menus = Array.from(document.querySelectorAll<HTMLElement>(".menu"));
        this.contextMenuEl = menus.find(menuEl => !this.contextMenuExistingElements.has(menuEl))
            ?? menus[menus.length - 1]
            ?? null;
        if (!this.contextMenuEl) {
            if (attempt < 2) {
                window.requestAnimationFrame(() => this.initializeContextMenuKeyboard(menu, attempt + 1));
            }
            return;
        }
        // Theme only menus opened by this view; other Obsidian menus stay
        // untouched even when a built-in theme is selected.
        this.contextMenuEl.addClass("fcn-context-menu");
        this.contextMenuEl.tabIndex = -1;
        this.contextMenuFilterEl = this.contextMenuEl.createDiv("fcn-context-menu-filter");
        this.contextMenuFilterEl.hide();
        this.selectContextMenuItem(0);
        this.contextMenuEl.focus();
    }

    private closeContextMenu(restoreFocus = true): void {
        const menu = this.contextMenu;
        const origin = this.contextMenuOrigin;
        this.clearContextMenuState();
        menu?.hide();
        if (restoreFocus) {
            origin?.focus();
        }
    }

    private clearContextMenuState(): void {
        this.contextMenu = null;
        this.contextMenuEl = null;
        this.contextMenuExistingElements.clear();
        this.contextMenuOrigin = null;
        this.contextMenuFilter = "";
        this.contextMenuFilterEl = null;
        this.contextMenuActiveIndex = 0;
    }

    private configureContextMenuKeyboard(menu: Menu): void {
        const menuInternals = menu as unknown as {
            scope: {
                keys: Array<{ key: string | null }>;
                register(
                    modifiers: string[] | null,
                    key: string | null,
                    callback: (event: KeyboardEvent) => boolean | void
                ): unknown;
            };
        };
        const scope = menuInternals.scope;
        scope.keys = scope.keys.filter(binding => !["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(binding.key ?? ""));
        scope.register(null, null, event => this.handleContextMenuKeyDown(event) ? false : undefined);
    }

    private handleContextMenuKeyDown(event: KeyboardEvent): boolean {
        if (!this.contextMenu) {
            return false;
        }
        const items = this.getVisibleContextMenuItems();
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            this.selectContextMenuItem(this.contextMenuActiveIndex + (event.key === "ArrowDown" ? 1 : -1));
            return true;
        }
        if (event.key === "Enter") {
            items[this.contextMenuActiveIndex]?.click();
            return true;
        }
        if (event.key === "Escape" || event.key === "Backspace") {
            if (this.contextMenuFilter) {
                this.updateContextMenuFilter("");
            } else {
                this.closeContextMenu();
            }
            return true;
        }
        if (event.key === " " || event.code === "Space") {
            this.closeContextMenu();
            return true;
        }
        if (/^[\p{L}\p{N}]$/u.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
            this.updateContextMenuFilter(`${this.contextMenuFilter}${event.key.toLocaleLowerCase()}`);
            return true;
        }
        return false;
    }

    private getVisibleContextMenuItems(): HTMLElement[] {
        return Array.from(this.contextMenuEl?.querySelectorAll<HTMLElement>(".menu-item") ?? [])
            .filter(item => !item.hasClass("fcn-context-menu-filtered-out"))
            .filter(item => !item.hasClass("is-disabled") && item.getAttribute("aria-disabled") !== "true");
    }

    private selectContextMenuItem(index: number): void {
        const items = this.getVisibleContextMenuItems();
        this.contextMenuEl?.querySelectorAll<HTMLElement>(".fcn-context-menu-active")
            .forEach(item => item.removeClass("fcn-context-menu-active"));
        if (items.length === 0) {
            this.contextMenuActiveIndex = 0;
            return;
        }
        this.contextMenuActiveIndex = (index % items.length + items.length) % items.length;
        const activeItem = items[this.contextMenuActiveIndex];
        activeItem.addClass("fcn-context-menu-active");
        activeItem.scrollIntoView({ block: "nearest" });
    }

    private updateContextMenuFilter(query: string): void {
        this.contextMenuFilter = query;
        const menuEl = this.contextMenuEl;
        if (!menuEl) {
            return;
        }
        menuEl.querySelectorAll<HTMLElement>(".menu-item").forEach(item => {
            const title = item.querySelector<HTMLElement>(".menu-item-title")?.getText() ?? item.getText();
            item.toggleClass("fcn-context-menu-filtered-out", Boolean(query) && !filterNameMatches(title, query));
        });
        menuEl.querySelectorAll<HTMLElement>(".menu-separator").forEach(separator => {
            separator.toggleClass("fcn-context-menu-filtered-out", Boolean(query));
        });
        if (this.contextMenuFilterEl) {
            this.contextMenuFilterEl.setText(t("筛选：{0}", [query]));
            this.contextMenuFilterEl.toggle(Boolean(query));
        }
        this.selectContextMenuItem(0);
    }

    private promptRename(item: TAbstractFile): void {
        if (!item.parent) {
            new Notice(t("仓库根目录不能重命名。"), 2500);
            return;
        }
        new TextInputModal(this.plugin.app, t("重命名"), t("输入新名称"), item.name, t("保存"), async name => {
            const nextPath = joinVaultPath(item.parent!, name);
            if (nextPath === item.path) {
                return;
            }
            if (this.plugin.app.vault.getAbstractFileByPath(nextPath)) {
                new Notice(t("同名文件或目录已存在。"), 3000);
                return;
            }
            await this.plugin.app.fileManager.renameFile(item, nextPath);
        }, name => {
            const nextPath = joinVaultPath(item.parent!, name);
            return nextPath !== item.path && this.plugin.app.vault.getAbstractFileByPath(nextPath)
                ? t("同名文件或目录已存在。")
                : null;
        }).open();
    }

    private promptMove(item: TAbstractFile): void {
        this.promptBatchMove([item]);
    }

    private promptBatchMove(items: TAbstractFile[]): void {
        const parentPath = items[0]?.parent?.path;
        if (!parentPath || items.some(item => item.parent?.path !== parentPath)) {
            new Notice(t("只能批量移动同一目录下的项目。"), 3000);
            return;
        }
        const excludedPaths = new Set<string>();
        excludedPaths.add(parentPath);
        items.filter((item): item is TFolder => item instanceof TFolder).forEach(item => {
            this.plugin.app.vault.getAllLoadedFiles()
                .filter((candidate): candidate is TFolder => candidate instanceof TFolder)
                .filter(candidate => candidate.path === item.path || candidate.path.startsWith(`${item.path}/`))
                .forEach(candidate => excludedPaths.add(candidate.path));
        });
        new FolderDestinationModal(this.plugin.app, excludedPaths, async targetFolder => {
            await this.moveItemsTo(items, targetFolder);
        }).open();
    }

    private canMoveItemsTo(items: TAbstractFile[], targetFolder: TFolder): boolean {
        return items.length > 0 && items.every(item => {
            if (!item.parent || targetFolder.path === item.parent.path) {
                return false;
            }
            if (item instanceof TFolder && (targetFolder.path === item.path || targetFolder.path.startsWith(`${item.path}/`))) {
                return false;
            }
            return !this.plugin.app.vault.getAbstractFileByPath(joinVaultPath(targetFolder, item.name));
        });
    }

    private async moveItemsTo(items: TAbstractFile[], targetFolder: TFolder): Promise<void> {
        if (items.length === 0) {
            return;
        }
        if (items.some(item => !item.parent || targetFolder.path === item.parent.path)) {
            new Notice(t("目标目录不能是项目当前所在目录。"), 3000);
            return;
        }
        if (items.some(item => item instanceof TFolder &&
            (targetFolder.path === item.path || targetFolder.path.startsWith(`${item.path}/`)))) {
            new Notice(t("不能将文件夹移动到自身或其子目录。"), 3000);
            return;
        }
        const moves = items.map(item => ({
            item,
            nextPath: joinVaultPath(targetFolder, item.name),
            kind: item instanceof TFolder ? "folder" as const : "file" as const
        }));
        if (moves.some(move => Boolean(this.plugin.app.vault.getAbstractFileByPath(move.nextPath)))) {
            new Notice(t("目标目录已有同名文件或目录，未移动任何项目。"), 3500);
            return;
        }
        try {
            for (const move of moves) {
                await this.plugin.app.fileManager.renameFile(move.item, move.nextPath);
            }
        } catch (error) {
            console.error("Folder Column Navigator: batch move failed", error);
            new Notice(t("移动过程中发生错误，请检查文件状态。"), 4000);
            this.refresh();
            return;
        }
        this.clearItemSelection();
        const firstMove = moves[0];
        if (firstMove) {
            this.revealMovedItem(targetFolder, firstMove.nextPath, firstMove.kind);
        }
        new Notice(t("已移动 {0} 个项目。", [moves.length]), 2500);
    }

    private canReorderItems(items: TAbstractFile[], targetItem: TAbstractFile, parent: TFolder): boolean {
        if (items.length === 0 || targetItem.parent?.path !== parent.path ||
            items.some(item => item.parent?.path !== parent.path)) {
            return false;
        }
        if (!this.plugin.settings.groupItems || !this.plugin.settings.groupProperty.trim()) {
            return true;
        }
        const children = [...parent.children].sort((left, right) => this.compareItems(left, right, parent));
        const groupByPath = new Map<string, string>();
        this.getItemGroups(children).forEach(group => {
            group.items.forEach(item => groupByPath.set(item.path, group.key));
        });
        const targetGroup = groupByPath.get(targetItem.path);
        return items.every(item => groupByPath.get(item.path) === targetGroup);
    }

    private async reorderItems(
        items: TAbstractFile[],
        targetItem: TAbstractFile,
        parent: TFolder,
        insertAfter: boolean
    ): Promise<void> {
        if (!this.canReorderItems(items, targetItem, parent)) {
            return;
        }
        const selectedPaths = new Set(items.map(item => item.path));
        const current = [...parent.children].sort((left, right) => this.compareItems(left, right, parent));
        const dragged = current.filter(item => selectedPaths.has(item.path));
        const remaining = current.filter(item => !selectedPaths.has(item.path));
        const targetIndex = remaining.findIndex(item => item.path === targetItem.path);
        if (targetIndex < 0) {
            return;
        }
        remaining.splice(targetIndex + (insertAfter ? 1 : 0), 0, ...dragged);
        await this.plugin.updateCustomItemOrder(parent.path, remaining.map(item => item.path));
    }

    private async deleteItem(item: TAbstractFile): Promise<void> {
        if (await this.plugin.app.fileManager.promptForDeletion(item)) {
            await this.plugin.app.fileManager.trashFile(item);
        }
    }

    private confirmBatchDelete(items: TAbstractFile[]): void {
        new ConfirmationModal(
            this.plugin.app,
            t("确认删除"),
            t("确定要将选中的 {0} 个文件或目录移到系统废纸篓吗？", [items.length]),
            t("删除"),
            async () => {
                let deletedCount = 0;
                try {
                    for (const item of items) {
                        await this.plugin.app.fileManager.trashFile(item);
                        deletedCount += 1;
                    }
                } catch (error) {
                    console.error("Folder Column Navigator: batch deletion failed", error);
                    new Notice(t("已删除 {0} 个项目，后续删除失败。", [deletedCount]), 4000);
                    this.refresh();
                    return;
                }
                this.clearItemSelection();
                new Notice(t("已删除 {0} 个项目。", [deletedCount]), 2500);
            }
        ).open();
    }

    private promptBatchSetProperty(files: TFile[]): void {
        if (files.length === 0 || files.some(file => file.extension.toLocaleLowerCase() !== "md")) {
            return;
        }
        const propertyNames = new Set(["group", "aliases", "tags"]);
        this.plugin.app.vault.getMarkdownFiles().forEach(file => {
            const frontmatter = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
            if (!frontmatter) {
                return;
            }
            Object.keys(frontmatter)
                .filter(property => property !== "position")
                .forEach(property => propertyNames.add(property));
        });
        new BatchPropertyModal(
            this.plugin.app,
            [...propertyNames].sort((left, right) => left.localeCompare(right)),
            property => this.resolveBatchPropertyType(files, property),
            request => this.applyBatchProperty(files, request)
        ).open();
    }

    private resolveBatchPropertyType(files: TFile[], property: string): PropertyTypeResolution {
        const detectedTypes = new Set<PropertyValueType>();
        files.forEach(file => {
            const frontmatter = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
            if (!frontmatter || !Object.prototype.hasOwnProperty.call(frontmatter, property)) {
                return;
            }
            const detected = this.inferPropertyValueType(frontmatter[property]);
            if (detected) {
                detectedTypes.add(detected);
            }
        });
        if (detectedTypes.size > 1) {
            return {
                type: null,
                error: t("所选文件中的同名属性类型不一致，不能批量设置。")
            };
        }
        return {
            type: detectedTypes.values().next().value ?? null,
            error: null
        };
    }

    private inferPropertyValueType(value: unknown): PropertyValueType | null {
        if (Array.isArray(value)) {
            return "list";
        }
        if (typeof value === "boolean") {
            return "checkbox";
        }
        if (typeof value === "number" && Number.isFinite(value)) {
            return "number";
        }
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
            return value.getHours() || value.getMinutes() || value.getSeconds() ? "datetime" : "date";
        }
        if (typeof value === "string") {
            const normalized = value.trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
                return "date";
            }
            if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(normalized)) {
                return "datetime";
            }
            return "text";
        }
        return null;
    }

    private isValidDateParts(year: number, month: number, day: number): boolean {
        const date = new Date(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
    }

    private parsePropertyValue(type: PropertyValueType, rawValue: string): { value: unknown; error: string | null } {
        if (type === "text") {
            return { value: rawValue, error: null };
        }
        if (type === "list") {
            const values = rawValue.split(/[,，\n]/).map(value => value.trim()).filter(Boolean);
            return values.length > 0
                ? { value: values, error: null }
                : { value: null, error: t("请输入至少一个列表值。") };
        }
        if (type === "number") {
            const value = Number(rawValue);
            return Number.isFinite(value)
                ? { value, error: null }
                : { value: null, error: t("属性值必须是有效数字。") };
        }
        if (type === "checkbox") {
            const normalized = rawValue.toLocaleLowerCase();
            if (["true", "1", "是", "勾选", "checked"].includes(normalized)) {
                return { value: true, error: null };
            }
            if (["false", "0", "否", "未勾选", "unchecked"].includes(normalized)) {
                return { value: false, error: null };
            }
            return { value: null, error: t("复选框值请输入 true/false、是/否或 1/0。") };
        }
        if (type === "date") {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawValue);
            if (!match || !this.isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3]))) {
                return { value: null, error: t("日期必须使用 YYYY-MM-DD 格式。") };
            }
            return { value: rawValue, error: null };
        }
        const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(rawValue);
        if (!match ||
            !this.isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3])) ||
            Number(match[4]) > 23 ||
            Number(match[5]) > 59) {
            return { value: null, error: t("日期时间必须使用 YYYY-MM-DDTHH:mm 格式。") };
        }
        return { value: rawValue.replace(" ", "T"), error: null };
    }

    private async applyBatchProperty(files: TFile[], request: BatchPropertyRequest): Promise<string | null> {
        const resolution = this.resolveBatchPropertyType(files, request.property);
        if (resolution.error) {
            return resolution.error;
        }
        if (resolution.type && resolution.type !== request.type) {
            return t("输入类型与现有属性类型不匹配。");
        }
        const parsed = this.parsePropertyValue(request.type, request.rawValue);
        if (parsed.error) {
            return parsed.error;
        }
        const results: Array<{ path: string; value: string }> = [];
        try {
            for (const file of files) {
                let latestValue: unknown = parsed.value;
                await this.plugin.app.fileManager.processFrontMatter(file, frontmatter => {
                    if (request.type === "list") {
                        const existing = Array.isArray(frontmatter[request.property])
                            ? frontmatter[request.property]
                            : [];
                        const additions = parsed.value as unknown[];
                        latestValue = [...existing];
                        additions.forEach(addition => {
                            if (!(latestValue as unknown[]).some(value => String(value) === String(addition))) {
                                (latestValue as unknown[]).push(addition);
                            }
                        });
                    }
                    frontmatter[request.property] = latestValue;
                });
                results.push({
                    path: file.path,
                    value: this.formatPropertySummaryValue(latestValue)
                });
            }
        } catch (error) {
            console.error("Folder Column Navigator: batch property update failed", error);
            return t("属性写入失败；已成功修改 {0} 个文件，请检查文件状态。", [results.length]);
        }
        window.setTimeout(() => {
            new PropertyUpdateSummaryModal(this.plugin.app, request.property, results).open();
        }, 0);
        return null;
    }

    private formatPropertySummaryValue(value: unknown): string {
        if (Array.isArray(value)) {
            return value.map(entry => String(entry)).join(", ");
        }
        if (value instanceof Date) {
            return value.toISOString();
        }
        return String(value);
    }

    private promptCreateNote(folder: TFolder): void {
        this.promptCreateFile(folder, t("新建笔记"), t("未命名笔记.md"), t("创建"), name => name.endsWith(".md") ? name : `${name}.md`, "");
    }

    /** Create the conventional same-name folder note directly inside a folder. */
    private async createFolderNote(folder: TFolder): Promise<void> {
        const existingFolderNote = this.getFolderNote(folder, true);
        if (existingFolderNote) {
            new Notice(t("当前文件夹已经存在文件夹笔记：{0}", [existingFolderNote.name]), 3000);
            return;
        }
        const path = joinVaultPath(folder, `${folder.name}.md`);
        if (this.plugin.app.vault.getAbstractFileByPath(path)) {
            new Notice(t("同名文件或目录已存在。"), 3000);
            return;
        }
        const file = await this.plugin.app.vault.create(path, "");
        await this.openFile(file);
    }

    private promptCreateFolder(folder: TFolder): void {
        new TextInputModal(this.plugin.app, t("新建子文件夹"), t("输入文件夹名称"), t("未命名文件夹"), t("创建"), async name => {
            const path = joinVaultPath(folder, name);
            if (this.plugin.app.vault.getAbstractFileByPath(path)) {
                new Notice(t("同名文件或目录已存在。"), 3000);
                return;
            }
            await this.plugin.app.vault.createFolder(path);
        }, name => this.getDuplicateNameError(folder, name)).open();
    }

    private promptCreateCanvas(folder: TFolder): void {
        this.promptCreateFile(folder, t("新建白板"), t("未命名白板.canvas"), t("创建"), name => name.endsWith(".canvas") ? name : `${name}.canvas`, "{\n\t\"nodes\": [],\n\t\"edges\": []\n}");
    }

    private promptCreateBase(folder: TFolder): void {
        this.promptCreateFile(folder, t("新建数据库"), t("未命名数据库.base"), t("创建"), name => name.endsWith(".base") ? name : `${name}.base`, t("views:\n  - type: table\n    name: 表格\n"));
    }

    private promptCreateFile(
        folder: TFolder,
        title: string,
        initialName: string,
        submitLabel: string,
        normalizeName: (name: string) => string,
        content: string
    ): void {
        new TextInputModal(this.plugin.app, title, t("输入名称"), initialName, submitLabel, async name => {
            const path = joinVaultPath(folder, normalizeName(name));
            if (this.plugin.app.vault.getAbstractFileByPath(path)) {
                new Notice(t("同名文件或目录已存在。"), 3000);
                return;
            }
            const file = await this.plugin.app.vault.create(path, content);
            await this.openFile(file);
        }, name => this.getDuplicateNameError(folder, normalizeName(name))).open();
    }

    private getDuplicateNameError(folder: TFolder, name: string): string | null {
        return this.plugin.app.vault.getAbstractFileByPath(joinVaultPath(folder, name))
            ? t("同名文件或目录已存在。")
            : null;
    }

    private async openFileInNewTab(file: TFile): Promise<void> {
        await this.openFile(file, true);
    }

    private setRowMetadata(row: HTMLElement, columnIndex: number, itemIndex: number, kind: string, path: string): void {
        row.dataset.fcnRow = "column";
        row.dataset.fcnColumn = String(columnIndex);
        row.dataset.fcnIndex = String(itemIndex);
        row.dataset.fcnKind = kind;
        row.dataset.fcnPath = path;
    }

    private getFileDisplayName(file: TFile): string {
        return this.plugin.settings.hideFileExtensions ? file.basename : file.name;
    }

    private getItemDisplayName(item: TAbstractFile, fallback: string, enabled: boolean): string {
        if (!enabled || !this.plugin.settings.itemDisplayProperty.trim()) {
            return fallback;
        }
        return this.getItemPropertyValue(
            item,
            this.plugin.settings.itemDisplayProperty,
            item instanceof TFolder
        ) ?? fallback;
    }

    private getItemPropertyValue(
        item: TAbstractFile,
        property: string,
        allowFolderNoteWhenDisabled = false
    ): string | null {
        const sourceFile = item instanceof TFolder
            ? this.getFolderNote(item, allowFolderNoteWhenDisabled)
            : item instanceof TFile ? item : null;
        if (!sourceFile) {
            return null;
        }
        const frontmatter = this.plugin.app.metadataCache.getFileCache(sourceFile)?.frontmatter;
        return this.getFirstMetadataValue(frontmatter?.[property]);
    }

    private getItemPropertyValues(
        item: TAbstractFile,
        property: string,
        allowFolderNoteWhenDisabled = false
    ): string[] {
        const sourceFile = item instanceof TFolder
            ? this.getFolderNote(item, allowFolderNoteWhenDisabled)
            : item instanceof TFile ? item : null;
        if (!sourceFile) {
            return [];
        }
        const frontmatter = this.plugin.app.metadataCache.getFileCache(sourceFile)?.frontmatter;
        return this.getGroupMetadataValues(frontmatter?.[property]);
    }

    private getGroupMetadataValues(value: unknown): string[] {
        if (Array.isArray(value)) {
            return value.flatMap(entry => this.getGroupMetadataValues(entry));
        }
        if (typeof value === "string") {
            return value.split(/[,，]/)
                .map(entry => entry.trim())
                .filter(Boolean);
        }
        const formatted = this.formatMetadataValue(value);
        return formatted ? [formatted] : [];
    }

    private getFirstMetadataValue(value: unknown): string | null {
        if (Array.isArray(value)) {
            for (const entry of value) {
                const first = this.getFirstMetadataValue(entry);
                if (first) {
                    return first;
                }
            }
            return null;
        }
        return this.formatMetadataValue(value);
    }

    private getFolderNote(folder: TFolder, allowWhenDisabled = false): TFile | null {
        if (!allowWhenDisabled && !this.plugin.settings.showFolderNotes) {
            return null;
        }
        const directFiles = folder.children.filter((child): child is TFile => child instanceof TFile);
        if (this.plugin.settings.folderNoteMatchFolderName) {
            const sameNameNote = directFiles.find(file => file.basename === folder.name);
            if (sameNameNote) {
                return sameNameNote;
            }
        }
        if (!this.plugin.settings.folderNoteMatchSpecialName) {
            return null;
        }
        const specialNames = new Set(this.plugin.settings.folderNoteSpecialNames.map(name => name.toLocaleLowerCase()));
        return directFiles.find(file => specialNames.has(file.basename.toLocaleLowerCase())) ?? null;
    }

    private isFolderNote(file: TAbstractFile, parent: TFolder): boolean {
        return file instanceof TFile && this.getFolderNote(parent)?.path === file.path;
    }

    private getFrontmatterDetail(file: TFile, keys: string[]): string | null {
        if (keys.length === 0) {
            return null;
        }
        const frontmatter = this.plugin.app.metadataCache.getFileCache(file)?.frontmatter;
        const details = keys.map(key => {
            const value = this.formatMetadataValue(frontmatter?.[key]);
            return value ? (this.plugin.settings.showMetadataNames ? `${key}: ${value}` : value) : null;
        }).filter((detail): detail is string => Boolean(detail));
        return details.length > 0 ? details.join(" · ") : null;
    }

    private formatMetadataValue(value: unknown): string | null {
        if (typeof value === "string") {
            return value.trim() || null;
        }
        if (typeof value === "number" || typeof value === "boolean") {
            return String(value);
        }
        if (value instanceof Date && !Number.isNaN(value.getTime())) {
            return formatCalendarDate(value);
        }
        if (Array.isArray(value)) {
            const values = value.map(entry => this.formatMetadataValue(entry)).filter((entry): entry is string => Boolean(entry));
            return values.length > 0 ? values.join(" · ") : null;
        }
        return null;
    }

    private getFileDetail(file: TFile): string | null {
        const details = [this.getFrontmatterDetail(file, this.plugin.settings.fileMetadataKeys)];
        if (this.plugin.settings.fileDateDisplay === "created") {
            details.push(formatCalendarDate(new Date(file.stat.ctime)));
        } else if (this.plugin.settings.fileDateDisplay === "modified") {
            details.push(formatCalendarDate(new Date(file.stat.mtime)));
        }
        const visibleDetails = details.filter((detail): detail is string => Boolean(detail));
        return visibleDetails.length > 0 ? visibleDetails.join(" · ") : null;
    }

    private compareItems(a: TAbstractFile, b: TAbstractFile, parent: TFolder): number {
        // Folder notes always stay at the top, regardless of the active sort
        // mode, including manually persisted custom ordering.
        const folderNoteDifference = Number(this.isFolderNote(b, parent)) - Number(this.isFolderNote(a, parent));
        if (folderNoteDifference !== 0) {
            return folderNoteDifference;
        }
        if (this.plugin.settings.sortField === "custom") {
            const order = new Map(this.plugin.getCustomItemOrder(parent.path).map((path, index) => [path, index]));
            const aIndex = order.get(a.path);
            const bIndex = order.get(b.path);
            if (aIndex !== undefined || bIndex !== undefined) {
                return (aIndex ?? Number.MAX_SAFE_INTEGER) - (bIndex ?? Number.MAX_SAFE_INTEGER);
            }
        }
        const folderDifference = Number(b instanceof TFolder) - Number(a instanceof TFolder);
        if (folderDifference !== 0) {
            return folderDifference;
        }

        if (this.plugin.settings.sortField === "name") {
            const nameDifference = compareNames(a, b);
            return this.plugin.settings.sortDirection === "asc" ? nameDifference : -nameDifference;
        }

        const timestampDifference = getTimestamp(a, this.plugin.settings.sortField) - getTimestamp(b, this.plugin.settings.sortField);
        if (timestampDifference !== 0) {
            return this.plugin.settings.sortDirection === "asc" ? timestampDifference : -timestampDifference;
        }
        return compareNames(a, b);
    }

    private selectNavigationPath(path: string, revealFocus = true): void {
        if (!this.plugin.getFolder(path)) {
            return;
        }
        this.rememberNavigationPosition();
        this.clearItemSelection();
        const position = this.navigationPositions.get(path);
        if (position) {
            this.restoreNavigationPosition(path, position, revealFocus);
            return;
        }
        this.setColumnState(path, [path]);
        this.selectedFilePath = null;
        this.childColumnSelections.clear();
        this.activeColumnIndex = 0;
        this.refresh();
        if (revealFocus) this.focusFirstColumnItem(0);
    }

    private rememberNavigationPosition(): void {
        const existing = this.navigationPositions.get(this.navigationBasePath);
        const focusedRow = this.lastFocusedRow?.area === "column" ? this.lastFocusedRow : null;
        this.navigationPositions.set(this.navigationBasePath, {
            columnPaths: [...this.columnPaths],
            activeColumnIndex: this.activeColumnIndex,
            selectedFilePath: this.selectedFilePath,
            focusedPath: focusedRow?.path ?? existing?.focusedPath ?? "",
            focusedKind: focusedRow?.kind ?? existing?.focusedKind,
            focusedColumnIndex: focusedRow?.columnIndex ?? existing?.focusedColumnIndex ?? this.activeColumnIndex
        });
    }

    private restoreNavigationPosition(path: string, position: NavigationPosition, revealFocus = true): void {
        this.clearItemSelection();
        this.setColumnState(path, position.columnPaths);
        this.syncVerticalTreeExpansionFromColumnPaths();
        this.selectedFilePath = position.selectedFilePath;
        this.activeColumnIndex = Math.max(0, Math.min(position.activeColumnIndex, this.columnPaths.length - 1));
        this.refresh();
        if (revealFocus) window.requestAnimationFrame(() => this.focusNavigationPosition(position));
    }

    private focusNavigationPosition(position: NavigationPosition): void {
        const columnIndex = Math.max(0, Math.min(position.focusedColumnIndex, this.columnPaths.length - 1));
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        const row = position.focusedPath
            ? Array.from(column?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
                .find(item => item.dataset.fcnPath === position.focusedPath && item.dataset.fcnKind === position.focusedKind)
            : null;
        if (row) {
            this.activeColumnIndex = columnIndex;
            this.ensureColumnVisible(columnIndex);
            row.focus();
            this.ensureRowVisibleVertically(row);
            return;
        }
        this.focusFirstColumnItem(this.activeColumnIndex);
    }

    private previewNavigationPath(path: string): void {
        if (!this.plugin.getFolder(path)) {
            return;
        }
        if (this.draggedItemPaths.length === 0) {
            this.clearItemSelection();
        }
        this.setColumnState(path, [path]);
        this.selectedFilePath = null;
        this.childColumnSelections.clear();
        this.activeColumnIndex = 0;
        this.refresh();
        this.focusNavigationPath();
    }

    private openFolderColumn(path: string, columnIndex: number, focusNextColumn = true, revealFocus = true): void {
        if (!this.plugin.getFolder(path)) {
            return;
        }
        const verticalTree = this.isVerticalTreeColumn(columnIndex) || this.willOpenIntoVerticalTree(columnIndex);
        if (verticalTree && (
            this.columnPaths[columnIndex] === path ||
            (this.columnPaths[columnIndex + 1] === path && this.verticalTreeExpandedPaths.has(path))
        )) {
            this.focusFolderPath(path, columnIndex, revealFocus);
            return;
        }
        if (verticalTree) {
            if (this.plugin.settings.verticalTreeCollapseSiblings && !this.verticalTreeExpandedPaths.has(path)) {
                this.collapseVerticalTreeSiblings(path);
            }
            this.verticalTreeExpandedPaths.add(path);
        }
        this.columnPaths = verticalTree
            ? this.getVerticalTreeFocusPaths(path, columnIndex)
            : [...this.columnPaths.slice(0, columnIndex + 1), path];
        this.selectedFilePath = null;
        this.activeColumnIndex = verticalTree ? columnIndex : (focusNextColumn ? columnIndex + 1 : columnIndex);
        this.refresh();
        if (verticalTree) {
            this.focusFolderPath(path, columnIndex, revealFocus);
            return;
        }
        if (focusNextColumn) {
            const remembered = this.childColumnSelections.get(this.columnPaths[columnIndex]);
            if (remembered?.childPath === path) {
                this.focusRememberedChildItem(columnIndex + 1, remembered);
            } else {
                this.focusFirstColumnItem(columnIndex + 1);
            }
        } else {
            this.focusFolderPath(path, columnIndex, revealFocus);
        }
    }

    private async openFile(file: TFile, openInNewTab = false, revealFocus = true): Promise<void> {
        const workspace = this.plugin.app.workspace;
        const existingLeaf = workspace.getLeavesOfType("markdown")
            .find(leaf => leaf.view instanceof FileView && leaf.view.file?.path === file.path);
        if (existingLeaf) {
            workspace.setActiveLeaf(existingLeaf, { focus: false });
            window.setTimeout(() => this.focusFilePath(file.path, revealFocus), 0);
            return;
        }

        const targetLeaf = workspace.getLeaf(openInNewTab ? "tab" : false);
        await targetLeaf.openFile(file, { active: true });
        window.setTimeout(() => this.focusFilePath(file.path, revealFocus), 0);
    }

    revealActiveFile(): void {
        const file = this.plugin.app.workspace.getActiveFile();
        if (!file) {
            new Notice(t("当前没有打开的笔记。"), 3000);
            return;
        }

        const matchingEntries = this.plugin.getNavigationEntries()
            .filter(entry => entry.path === ROOT_PATH || file.path.startsWith(`${entry.path}/`))
            .sort((a, b) => b.path.length - a.path.length);
        const basePath = matchingEntries[0]?.path ?? ROOT_PATH;
        const parentPath = file.parent?.path ?? ROOT_PATH;
        const columnPaths = this.buildFolderChain(basePath, parentPath);
        this.navigationBasePath = basePath;
        this.columnPaths = columnPaths;
        this.syncVerticalTreeExpansionFromColumnPaths();
        this.activeColumnIndex = columnPaths.length - 1;
        this.selectedFilePath = file.path;
        this.filterState = null;
        this.refresh();
        window.requestAnimationFrame(() => this.focusFilePath(file.path));
    }

    private revealMovedItem(targetFolder: TFolder, movedPath: string, itemKind: "file" | "folder"): void {
        const matchingEntries = this.plugin.getNavigationEntries()
            .filter(entry => entry.path === ROOT_PATH || targetFolder.path.startsWith(`${entry.path}/`) || entry.path === targetFolder.path)
            .sort((a, b) => b.path.length - a.path.length);
        const basePath = matchingEntries[0]?.path ?? ROOT_PATH;
        const columnPaths = this.buildFolderChain(basePath, targetFolder.path);
        this.navigationBasePath = basePath;
        this.columnPaths = columnPaths;
        this.syncVerticalTreeExpansionFromColumnPaths();
        this.activeColumnIndex = columnPaths.length - 1;
        this.selectedFilePath = itemKind === "file" ? movedPath : null;
        this.filterState = null;
        this.childColumnSelections.clear();
        this.refresh();
        window.requestAnimationFrame(() => {
            if (columnPaths.length === 1) {
                this.focusNavigationPath();
                return;
            }
            this.focusFolderPath(targetFolder.path, columnPaths.length - 2);
        });
    }

    private buildFolderChain(basePath: string, targetPath: string): string[] {
        if (basePath === targetPath) {
            return [basePath];
        }

        const descendants: string[] = [];
        let currentPath = targetPath;
        while (currentPath !== basePath && currentPath !== ROOT_PATH) {
            descendants.push(currentPath);
            const folder = this.plugin.getFolder(currentPath);
            currentPath = folder?.parent?.path ?? ROOT_PATH;
        }
        if (currentPath !== basePath) {
            return [basePath];
        }
        return [basePath, ...descendants.reverse()];
    }

    private focusFilePath(path: string, revealFocus = true): void {
        const row = Array.from(this.columnsEl.querySelectorAll<HTMLElement>('[data-fcn-row="column"]'))
            .find(item => item.dataset.fcnKind === "file" && item.dataset.fcnPath === path);
        if (!row) {
            return;
        }
        const columnIndex = Number(row.dataset.fcnColumn ?? this.activeColumnIndex);
        this.activeColumnIndex = columnIndex;
        if (revealFocus) this.ensureColumnVisible(columnIndex);
        // Native focus can recenter the whole scroll chain. Preserve the column
        // position and only reveal the row if it is actually outside the viewport.
        row.focus({ preventScroll: true });
        if (revealFocus) this.ensureRowVisibleVertically(row);
    }

    private setColumnState(basePath: string, paths: string[]): void {
        const normalizedBase = this.plugin.getFolder(basePath) ? basePath : ROOT_PATH;
        // Same-column navigation may skip intermediate ancestors. Accept only
        // descendants of the preceding column/base, never unrelated directories.
        const isDescendant = (path: string, ancestor: string): boolean =>
            ancestor === ROOT_PATH || path.startsWith(`${ancestor}/`);
        const first = paths[0];
        const replaceBase = this.plugin.settings.openFoldersInCurrentColumn &&
            this.plugin.settings.currentColumnStart === 1 && first &&
            this.plugin.getFolder(first) && isDescendant(first, normalizedBase);
        const nextPaths: string[] = [replaceBase ? first : normalizedBase];
        paths.forEach(path => {
            if (path === normalizedBase || !this.plugin.getFolder(path) || nextPaths.includes(path)) {
                return;
            }
            const parent = this.plugin.getFolder(path)?.parent;
            const previous = nextPaths[nextPaths.length - 1];
            if (parent?.path === previous || (
                this.plugin.settings.openFoldersInCurrentColumn &&
                nextPaths.length + 1 >= this.plugin.settings.currentColumnStart &&
                isDescendant(path, previous)
            )) {
                nextPaths.push(path);
            }
        });
        this.navigationBasePath = normalizedBase;
        this.columnPaths = nextPaths;
        this.activeColumnIndex = Math.max(0, nextPaths.length - 1);
    }

    private repairColumnState(): void {
        const previousActiveColumnIndex = this.activeColumnIndex;
        const base = this.plugin.getFolder(this.navigationBasePath) ? this.navigationBasePath : ROOT_PATH;
        this.setColumnState(base, this.columnPaths);
        this.activeColumnIndex = Math.max(0, Math.min(previousActiveColumnIndex, this.columnPaths.length - 1));
    }

    private applyNavigationWidth(width: number): void {
        this.resizeWidth = clampNavigationWidth(width);
        this.shellEl.setCssStyles({ gridTemplateColumns: `${this.resizeWidth}px 5px minmax(0, 1fr)` });
    }

    private startResize(event: PointerEvent): void {
        event.preventDefault();
        this.isResizing = true;
        this.resizePointerId = event.pointerId;
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        this.containerEl.addClass("fcn-is-resizing");
        document.addEventListener("pointermove", this.handleResizeMove);
        document.addEventListener("pointerup", this.handleResizeEnd, { once: true });
        document.addEventListener("pointercancel", this.handleResizeEnd, { once: true });
    }

    private readonly handleResizeMove = (event: PointerEvent): void => {
        if (!this.isResizing || this.resizePointerId !== event.pointerId) {
            return;
        }
        const rect = this.shellEl.getBoundingClientRect();
        this.applyNavigationWidth(event.clientX - rect.left);
    };

    private readonly handleResizeEnd = (): void => {
        if (!this.isResizing) {
            return;
        }
        const width = this.resizeWidth;
        this.stopResize();
        void this.plugin.updateNavigationWidth(width);
    };

    private stopResize(): void {
        this.isResizing = false;
        this.resizePointerId = null;
        this.containerEl.removeClass("fcn-is-resizing");
        document.removeEventListener("pointermove", this.handleResizeMove);
        document.removeEventListener("pointerup", this.handleResizeEnd);
        document.removeEventListener("pointercancel", this.handleResizeEnd);
    }

    private getColumnWidth(path: string): number {
        return clampColumnWidth(
            this.columnWidths.get(path)
                ?? this.plugin.settings.columnWidths[path]
                ?? this.columnPreferredWidths.get(path)
                ?? this.plugin.settings.columnMinWidth,
            this.plugin.settings.columnMinWidth,
            this.plugin.settings.columnMaxWidth
        );
    }

    private updateColumnPreferredWidth(column: HTMLElement, path: string): void {
        const preferredWidth = clampColumnWidth(
            Math.ceil(this.measureColumnContentWidth(column)),
            this.plugin.settings.columnMinWidth,
            this.plugin.settings.columnMaxWidth
        );
        this.columnPreferredWidths.set(path, preferredWidth);
        const width = this.getColumnWidth(path);
        if (this.columnWidths.has(path)) {
            this.columnWidths.set(path, width);
        }
        column.setCssProps({
            "--fcn-column-min-width": `${this.plugin.settings.columnMinWidth}px`,
            "--fcn-column-max-width": `${this.plugin.settings.columnMaxWidth}px`,
            "--fcn-column-width": `${width}px`
        });
    }

    private measureColumnContentWidth(column: HTMLElement): number {
        const measurement = column.cloneNode(true) as HTMLElement;
        measurement.addClass("fcn-column-measuring");
        this.containerEl.appendChild(measurement);
        try {
            const items = Array.from(measurement.querySelectorAll<HTMLElement>(".fcn-file-item, .fcn-item-group-header"));
            const header = measurement.querySelector<HTMLElement>(".fcn-column-header");
            const emptyState = measurement.querySelector<HTMLElement>(".fcn-empty-state");
            return Math.max(
                1,
                Math.ceil(measurement.getBoundingClientRect().width),
                ...items.map(item => this.measureRowContentWidth(item)),
                header ? this.measureRowContentWidth(header) : 0,
                emptyState ? this.measureRowContentWidth(emptyState) : 0
            );
        } finally {
            measurement.remove();
        }
    }

    private measureRowContentWidth(row: HTMLElement): number {
        const style = window.getComputedStyle(row);
        const horizontalPadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        const children = Array.from(row.children).filter((child): child is HTMLElement => child.instanceOf(HTMLElement));
        const contentWidth = children.reduce((total, child) => total + this.measureElementContentWidth(child), 0);
        return horizontalPadding + contentWidth + Math.max(0, children.length - 1) * gap;
    }

    private measureElementContentWidth(element: HTMLElement): number {
        const children = Array.from(element.children).filter((child): child is HTMLElement => child.instanceOf(HTMLElement));
        if (element.hasClass("fcn-item-content")) {
            return Math.max(
                Math.ceil(element.scrollWidth),
                ...children.map(child => this.measureElementContentWidth(child)),
                0
            );
        }
        return Math.max(Math.ceil(element.scrollWidth), Math.ceil(element.getBoundingClientRect().width));
    }

    private startColumnResize(event: PointerEvent, path: string): void {
        event.preventDefault();
        event.stopPropagation();
        const divider = event.currentTarget as HTMLElement;
        this.columnResize = {
            path,
            pointerId: event.pointerId,
            startX: event.clientX,
            startWidth: this.getColumnWidth(path)
        };
        divider.setPointerCapture(event.pointerId);
        this.containerEl.addClass("fcn-is-resizing");
        document.addEventListener("pointermove", this.handleColumnResizeMove);
        document.addEventListener("pointerup", this.handleColumnResizeEnd, { once: true });
        document.addEventListener("pointercancel", this.handleColumnResizeEnd, { once: true });
    }

    private readonly handleColumnResizeMove = (event: PointerEvent): void => {
        const resize = this.columnResize;
        if (!resize || resize.pointerId !== event.pointerId) {
            return;
        }
        const width = clampColumnWidth(
            resize.startWidth + event.clientX - resize.startX,
            this.plugin.settings.columnMinWidth,
            this.plugin.settings.columnMaxWidth
        );
        this.columnWidths.set(resize.path, width);
        const column = Array.from(this.columnsEl.querySelectorAll<HTMLElement>(".fcn-column"))
            .find(item => item.dataset.fcnPath === resize.path);
        column?.setCssProps({ "--fcn-column-width": `${width}px` });
    };

    private readonly handleColumnResizeEnd = (): void => {
        const resize = this.columnResize;
        const width = resize ? this.columnWidths.get(resize.path) : undefined;
        this.stopColumnResize();
        if (resize && width !== undefined) {
            void this.plugin.updateColumnWidth(resize.path, width);
        }
    };

    private stopColumnResize(): void {
        this.columnResize = null;
        this.containerEl.removeClass("fcn-is-resizing");
        document.removeEventListener("pointermove", this.handleColumnResizeMove);
        document.removeEventListener("pointerup", this.handleColumnResizeEnd);
        document.removeEventListener("pointercancel", this.handleColumnResizeEnd);
    }

    private handleKeyDown(event: KeyboardEvent): void {
        const target = event.targetNode?.instanceOf(HTMLElement) ? event.targetNode : null;
        if (!target) {
            return;
        }

        if (event.key === "Escape" && this.filterState) {
            event.preventDefault();
            this.clearFilter();
            return;
        }
        if (target.instanceOf(HTMLButtonElement) || target.instanceOf(HTMLSelectElement) || target.instanceOf(HTMLInputElement)) {
            return;
        }

        const navigationRow = target.closest<HTMLElement>('[data-fcn-row="navigation"]');
        const columnRow = target.closest<HTMLElement>('[data-fcn-row="column"]');
        const row = navigationRow ?? columnRow ?? this.restoreLastFocusedRow();
        const filterScope = navigationRow || columnRow
            ? this.resolveFilterScope(row)
            : this.filterState?.scope ?? this.resolveFilterScope(row);
        if (filterScope && /^[a-z0-9]$/i.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            this.appendFilter(filterScope, event.key);
            return;
        }
        if (filterScope && (event.key === "Backspace" || event.key === "Escape") && this.isFilterForScope(filterScope)) {
            event.preventDefault();
            this.updateFilter(filterScope, event.key === "Escape" ? "" : (this.filterState?.query.slice(0, -1) ?? ""));
            return;
        }

        const isDirectionalKey = event.key === "ArrowUp" || event.key === "ArrowDown" ||
            event.key === "ArrowLeft" || event.key === "ArrowRight";
        if (isDirectionalKey) {
            event.preventDefault();
        }
        if (!row) {
            return;
        }
        if (!navigationRow && !columnRow) {
            row.focus();
        }
        if (event.shiftKey && (event.key === "ArrowUp" || event.key === "ArrowDown") &&
            columnRow && (columnRow.dataset.fcnKind === "file" || columnRow.dataset.fcnKind === "folder")) {
            event.preventDefault();
            this.extendItemSelection(columnRow, event.key === "ArrowDown" ? 1 : -1);
            return;
        }
        if (event.shiftKey && event.key === "ArrowUp" && columnRow && this.plugin.settings.showRootFoldersAtTop) {
            event.preventDefault();
            this.focusNavigationPath();
            return;
        }
        if (event.key === " " || event.code === "Space") {
            event.preventDefault();
            this.showContextMenuForRow(row);
            return;
        }
        if (isDirectionalKey || event.key === "Enter") {
            event.preventDefault();
            this.handleRowKey(row, event.key);
        }
    }

    private showContextMenuForRow(row: HTMLElement): void {
        const path = row.dataset.fcnPath ?? "";
        const kind = row.dataset.fcnKind;
        const abstractItem = this.plugin.app.vault.getAbstractFileByPath(path);
        if ((abstractItem instanceof TFile || abstractItem instanceof TFolder) && row.dataset.fcnRow === "column") {
            this.prepareContextSelection(row, abstractItem);
            const selectedItems = this.getSelectedItems();
            if (selectedItems.length > 1) {
                this.showBatchContextMenu(selectedItems, row);
                return;
            }
        }
        if (kind === "file") {
            const file = abstractItem;
            if (file instanceof TFile) {
                this.showFileContextMenu(file, row);
            }
            return;
        }
        if (kind === "folder" || row.dataset.fcnRow === "navigation") {
            const folder = this.plugin.getFolder(path);
            if (folder) {
                const columnIndex = row.dataset.fcnRow === "column"
                    ? Number(row.dataset.fcnColumn ?? this.activeColumnIndex)
                    : undefined;
                this.showFolderContextMenu(folder, row, undefined, columnIndex);
            }
        }
    }

    private extendItemSelection(row: HTMLElement, offset: number): void {
        const path = row.dataset.fcnPath ?? "";
        const item = this.plugin.app.vault.getAbstractFileByPath(path);
        if (!(item instanceof TFile || item instanceof TFolder) || !item.parent) {
            return;
        }
        if (this.selectionParentPath !== item.parent.path || this.selectedItemPaths.size === 0) {
            this.replaceSelection(item);
        }
        const rows = this.getSelectableSiblingRows(item.parent.path, row.dataset.fcnColumn);
        const currentIndex = rows.indexOf(row);
        const nextRow = rows[Math.max(0, Math.min(rows.length - 1, currentIndex + offset))];
        const nextPath = nextRow?.dataset.fcnPath;
        if (!nextRow || !nextPath) {
            return;
        }
        this.selectedItemPaths.add(nextPath);
        this.selectionAnchorPath ??= item.path;
        this.updateSelectionClasses();
        nextRow.focus();
        this.markKeyboardSelection(nextRow);
        this.ensureRowVisibleVertically(nextRow);
    }

    private resolveFilterScope(row: HTMLElement | null): FilterScope | null {
        if (row?.dataset.fcnRow === "navigation") {
            return { area: "navigation" };
        }
        if (row?.dataset.fcnRow === "column") {
            return { area: "column", columnIndex: Number(row.dataset.fcnColumn ?? this.activeColumnIndex) };
        }
        return this.filterState?.scope ?? null;
    }

    private appendFilter(scope: FilterScope, character: string): void {
        const previousQuery = this.isFilterForScope(scope) ? this.filterState?.query ?? "" : "";
        this.updateFilter(scope, `${previousQuery}${character.toLocaleLowerCase()}`);
    }

    private updateFilter(scope: FilterScope, query: string): void {
        this.filterState = query ? { scope, query } : null;
        if (scope.area === "navigation") {
            this.renderNavigation();
            this.renderHeader();
            this.focusFirstVisibleNavigationItem();
            return;
        }
        this.activeColumnIndex = scope.columnIndex;
        this.renderColumns();
        window.requestAnimationFrame(() => this.focusFirstFilteredColumnItem(scope.columnIndex));
    }

    private clearFilter(): void {
        const filter = this.filterState;
        if (filter) {
            this.updateFilter(filter.scope, "");
        }
    }

    private isFilterForScope(scope: FilterScope): boolean {
        if (!this.filterState || this.filterState.scope.area !== scope.area) {
            return false;
        }
        if (scope.area === "navigation") {
            return true;
        }
        return this.filterState.scope.area === "column" && this.filterState.scope.columnIndex === scope.columnIndex;
    }

    private isNavigationFiltering(): boolean {
        return this.filterState?.scope.area === "navigation" && this.filterState.query.length > 0;
    }

    private getColumnFilterQuery(columnIndex: number): string {
        return this.filterState?.scope.area === "column" && this.filterState.scope.columnIndex === columnIndex
            ? this.filterState.query
            : "";
    }

    private focusFirstVisibleNavigationItem(): void {
        const row = Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]'))
            .find(item => !item.hasClass("is-filtered-out"));
        if (row) {
            row.focus();
        } else {
            this.containerEl.focus();
        }
    }

    private focusFirstFilteredColumnItem(columnIndex: number): void {
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        const row = Array.from(column?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(item => item.dataset.fcnKind !== "special");
        if (row) {
            this.activeColumnIndex = columnIndex;
            this.ensureColumnVisible(columnIndex);
            row.focus();
            this.ensureRowVisibleVertically(row);
        } else {
            this.containerEl.focus();
        }
    }

    private handleFocusIn(event: FocusEvent): void {
        const target = event.targetNode?.instanceOf(HTMLElement) ? event.targetNode : null;
        const navigationRow = target?.closest<HTMLElement>('[data-fcn-row="navigation"]');
        if (navigationRow) {
            this.markKeyboardSelection(navigationRow);
            this.lastFocusedRow = { area: "navigation", path: navigationRow.dataset.fcnPath ?? ROOT_PATH };
            return;
        }
        const columnRow = target?.closest<HTMLElement>('[data-fcn-row="column"]');
        if (columnRow) {
            this.activeColumnIndex = Number(columnRow.dataset.fcnColumn ?? 0);
            this.markKeyboardSelection(columnRow);
            this.lastFocusedRow = {
                area: "column",
                path: columnRow.dataset.fcnPath ?? "",
                columnIndex: this.activeColumnIndex,
                kind: columnRow.dataset.fcnKind
            };
            this.renderHeader();
        }
    }

    private handlePointerDown(event: PointerEvent): void {
        const target = event.targetNode?.instanceOf(HTMLElement) ? event.targetNode : null;
        if (!target) {
            return;
        }
        if (target.closest('[data-fcn-row], button, select, input, textarea, .fcn-resize-divider')) {
            return;
        }
        this.focusCurrentSelection(false);
    }

    private handleBlankClick(event: MouseEvent): void {
        const target = event.targetNode?.instanceOf(HTMLElement) ? event.targetNode : null;
        if (!target || target.closest('[data-fcn-row], button, select, input, textarea, .fcn-resize-divider')) {
            return;
        }
        this.focusCurrentSelection(false);
    }

    private markKeyboardSelection(row: HTMLElement): void {
        this.containerEl.querySelectorAll<HTMLElement>(".is-keyboard-selected, .is-root-folder-keyboard-selected").forEach(item => {
            item.removeClass("is-keyboard-selected");
            item.removeClass("is-root-folder-keyboard-selected");
        });
        if (row.hasClass("fcn-root-folder-item")) {
            row.addClass("is-root-folder-keyboard-selected");
            return;
        }
        row.addClass("is-keyboard-selected");
    }

    private focusCurrentSelection(revealFocus = true): void {
        const row = this.restoreLastFocusedRow();
        if (!row) {
            return;
        }
        this.markKeyboardSelection(row);
        row.focus({ preventScroll: true });
        if (revealFocus && row.dataset.fcnRow === "column") {
            const columnIndex = Number(row.dataset.fcnColumn ?? this.activeColumnIndex);
            this.activeColumnIndex = columnIndex;
            this.ensureColumnVisible(columnIndex);
            this.ensureRowVisibleVertically(row);
        }
    }

    private restoreLastFocusedRow(): HTMLElement | null {
        const rows = Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row]'));
        if (!this.lastFocusedRow) {
            return this.getDefaultFocusRow();
        }
        const lastFocusedRow = this.lastFocusedRow;
        const row = rows.find(row => {
            if (lastFocusedRow.area === "navigation") {
                return row.dataset.fcnRow === "navigation" && row.dataset.fcnPath === lastFocusedRow.path;
            }
            return row.dataset.fcnRow === "column" &&
                row.dataset.fcnPath === lastFocusedRow.path &&
                Number(row.dataset.fcnColumn ?? 0) === lastFocusedRow.columnIndex &&
                row.dataset.fcnKind === lastFocusedRow.kind;
        });
        return row ?? this.getDefaultFocusRow();
    }

    private getDefaultFocusRow(): HTMLElement | null {
        const activeColumn = this.columnsEl.querySelector<HTMLElement>(
            `.fcn-column[data-fcn-column="${this.activeColumnIndex}"]`
        );
        return Array.from(activeColumn?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(row => row.classList.contains("is-selected")) ??
            Array.from(activeColumn?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
                .find(row => row.dataset.fcnKind !== "special") ??
            Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]'))
                .find(row => row.classList.contains("is-selected")) ??
            Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]'))
                .find(row => row.dataset.fcnPath === this.navigationBasePath) ?? null;
    }

    private handleRowKey(row: HTMLElement, key: string): void {
        if (row.dataset.fcnRow === "navigation") {
            if (this.plugin.settings.showRootFoldersAtTop) {
                if (key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight") {
                    this.moveTopNavigationFocus(row, key);
                } else if (key === "Enter") {
                    this.selectNavigationPath(row.dataset.fcnPath ?? ROOT_PATH);
                }
                return;
            }

            if (key === "ArrowUp" || key === "ArrowDown") {
                this.moveNavigationFocus(row, key === "ArrowDown" ? 1 : -1);
            } else if (key === "ArrowRight") {
                this.selectNavigationPath(row.dataset.fcnPath ?? ROOT_PATH);
            } else if (key === "Enter") {
                this.selectNavigationPath(row.dataset.fcnPath ?? ROOT_PATH);
            }
            return;
        }

        const columnIndex = Number(row.dataset.fcnColumn ?? 0);
        const kind = row.dataset.fcnKind;
        const path = row.dataset.fcnPath ?? "";
        if (key === "ArrowUp" || key === "ArrowDown") {
            this.moveColumnFocus(columnIndex, row, key === "ArrowDown" ? 1 : -1);
        } else if (key === "ArrowLeft") {
            this.focusPreviousColumnOrNavigation(columnIndex);
        } else if (key === "ArrowRight" && kind === "folder") {
            this.openFolderColumn(path, columnIndex);
        } else if (key === "Enter") {
            if (kind === "folder") {
                const folder = this.plugin.getFolder(path);
                if (folder) this.activateFolder(folder, columnIndex);
            } else if (kind === "file") {
                const file = this.plugin.app.vault.getAbstractFileByPath(path);
                if (file instanceof TFile) {
                    void this.openFile(file);
                }
            } else if (kind === "special") {
                if (this.returnWithinCurrentColumn(columnIndex, true)) return;
                if (columnIndex === 0) return;
                if (this.collapseVerticalTreeLevel(columnIndex)) {
                    return;
                }
                this.columnPaths = this.columnPaths.slice(0, columnIndex);
                this.activeColumnIndex = columnIndex - 1;
                this.refresh();
                this.focusFirstColumnItem(columnIndex - 1);
            }
        }
    }

    private getVisibleNavigationRows(includeCollapsedRows = false): HTMLElement[] {
        return Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]'))
            .filter(row => !row.hasClass("is-filtered-out"))
            .filter(row => {
                if (includeCollapsedRows || row.parentElement !== this.rootFolderGrid || this.rootFoldersExpanded || !this.rootFolderGrid) {
                    return true;
                }
                const rowRect = row.getBoundingClientRect();
                const gridRect = this.rootFolderGrid.getBoundingClientRect();
                return rowRect.top >= gridRect.top && rowRect.bottom <= gridRect.bottom;
            });
    }

    private moveNavigationFocus(currentRow: HTMLElement, offset: number): void {
        const rows = this.getVisibleNavigationRows();
        const current = rows.indexOf(currentRow);
        const nextIndex = Math.max(0, Math.min(rows.length - 1, current + offset));
        const nextRow = rows[nextIndex];
        if (!nextRow) {
            return;
        }
        this.previewNavigationPath(nextRow.dataset.fcnPath ?? ROOT_PATH);
    }

    private moveTopNavigationFocus(currentRow: HTMLElement, key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"): void {
        const currentRect = currentRow.getBoundingClientRect();
        const currentCenterX = currentRect.left + currentRect.width / 2;
        const currentCenterY = currentRect.top + currentRect.height / 2;
        const findCandidate = (rows: HTMLElement[]): HTMLElement | undefined => rows
            .filter(row => row !== currentRow)
            .map(row => {
                const rect = row.getBoundingClientRect();
                return {
                    row,
                    centerX: rect.left + rect.width / 2,
                    centerY: rect.top + rect.height / 2,
                    height: rect.height
                };
            })
            .filter(candidate => {
                if (key === "ArrowLeft") {
                    return candidate.centerX < currentCenterX && Math.abs(candidate.centerY - currentCenterY) < Math.max(candidate.height, currentRect.height);
                }
                if (key === "ArrowRight") {
                    return candidate.centerX > currentCenterX && Math.abs(candidate.centerY - currentCenterY) < Math.max(candidate.height, currentRect.height);
                }
                return key === "ArrowUp"
                    ? candidate.centerY < currentCenterY
                    : candidate.centerY > currentCenterY;
            })
            .sort((a, b) => {
                const aPrimary = key === "ArrowLeft" || key === "ArrowRight"
                    ? Math.abs(a.centerX - currentCenterX)
                    : Math.abs(a.centerY - currentCenterY);
                const bPrimary = key === "ArrowLeft" || key === "ArrowRight"
                    ? Math.abs(b.centerX - currentCenterX)
                    : Math.abs(b.centerY - currentCenterY);
                const aCross = key === "ArrowLeft" || key === "ArrowRight"
                    ? Math.abs(a.centerY - currentCenterY)
                    : Math.abs(a.centerX - currentCenterX);
                const bCross = key === "ArrowLeft" || key === "ArrowRight"
                    ? Math.abs(b.centerY - currentCenterY)
                    : Math.abs(b.centerX - currentCenterX);
                return aPrimary - bPrimary || aCross - bCross;
            })[0]?.row;

        let nextRow = findCandidate(this.getVisibleNavigationRows());
        if (!nextRow && this.canExpandTopFoldersFrom(currentRow, key)) {
            this.rootFoldersExpanded = true;
            this.updateRootFolderOverflow();
            nextRow = findCandidate(this.getVisibleNavigationRows());
        }
        if (!nextRow && key === "ArrowDown") {
            this.focusFirstColumnItem(0);
            return;
        }
        if (!nextRow) {
            return;
        }
        nextRow.focus();
    }

    private canExpandTopFoldersFrom(currentRow: HTMLElement, key: string): boolean {
        if (key !== "ArrowDown" || this.rootFoldersExpanded || !this.rootFolderGrid ||
            currentRow.parentElement !== this.rootFolderGrid || this.rootFolderExpandButton?.hasClass("is-hidden")) {
            return false;
        }
        const visibleFolderRows = this.getVisibleNavigationRows()
            .filter(row => row.parentElement === this.rootFolderGrid);
        const bottom = Math.max(...visibleFolderRows.map(row => row.getBoundingClientRect().bottom));
        return Math.abs(currentRow.getBoundingClientRect().bottom - bottom) < 1;
    }

    private moveColumnFocus(columnIndex: number, currentRow: HTMLElement, offset: number): void {
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        if (!column) {
            return;
        }
        const rows = Array.from(column.querySelectorAll<HTMLElement>('[data-fcn-row="column"]'));
        const current = rows.indexOf(currentRow);
        if (this.plugin.settings.showRootFoldersAtTop && columnIndex === 0 && offset < 0 && current === 0) {
            this.focusNavigationPath();
            return;
        }
        const nextIndex = Math.max(0, Math.min(rows.length - 1, current + offset));
        this.activeColumnIndex = columnIndex;
        this.ensureColumnVisible(columnIndex);
        const nextRow = rows[nextIndex];
        nextRow?.focus();
        if (!nextRow) {
            return;
        }
        this.ensureRowVisibleVertically(nextRow);
        this.previewFocusedRow(nextRow, columnIndex);
    }

    private previewFocusedRow(row: HTMLElement, columnIndex: number): void {
        const kind = row.dataset.fcnKind;
        const path = row.dataset.fcnPath ?? "";
        if (kind === "folder" && (this.isVerticalTreeColumn(columnIndex) || this.willOpenIntoVerticalTree(columnIndex))) {
            if (this.columnPaths[columnIndex] === path || this.columnPaths[columnIndex + 1] === path) {
                return;
            }
            this.columnPaths = this.getVerticalTreeFocusPaths(path, columnIndex);
            this.activeColumnIndex = columnIndex;
            this.refresh();
            this.focusFolderPath(path, columnIndex);
            return;
        }
        if (kind === "folder" && this.columnPaths[columnIndex + 1] !== path) {
            this.openFolderColumn(path, columnIndex, false);
            return;
        }
        if (kind !== "folder" && this.collapseColumnsAfterNonFolderFocus(columnIndex, row.dataset.fcnParentPath)) {
            this.refresh();
            if (kind === "file") {
                this.focusFilePath(path);
            }
        }
    }

    /**
     * Keeps mouse and keyboard selection consistent: selecting a file or the
     * parent-row action closes columns that belonged to an opened sibling
     * folder. In vertical-tree mode, retain the parent branch containing the
     * focused row instead of trimming it at the rendered terminal column.
     */
    private collapseColumnsAfterNonFolderFocus(columnIndex: number, parentPath?: string): boolean {
        if (this.columnPaths.length <= columnIndex + 1) {
            return false;
        }
        const parentIndex = parentPath ? this.columnPaths.indexOf(parentPath) : -1;
        const endIndex = this.isVerticalTreeColumn(columnIndex) && parentIndex >= columnIndex + 1
            ? parentIndex + 1
            : columnIndex + 1;
        if (endIndex >= this.columnPaths.length) {
            return false;
        }
        this.columnPaths = this.columnPaths.slice(0, endIndex);
        return true;
    }

    private focusNavigationPath(): void {
        const row = Array.from(this.containerEl.querySelectorAll<HTMLElement>('[data-fcn-row="navigation"]'))
            .find(item => item.dataset.fcnPath === this.navigationBasePath);
        row?.focus();
    }

    private focusPreviousColumnOrNavigation(columnIndex: number): void {
        if (this.returnWithinCurrentColumn(columnIndex, true)) return;
        if (this.collapseVerticalTreeLevel(columnIndex)) {
            return;
        }
        if (columnIndex === 0) {
            if (this.plugin.settings.showRootFoldersAtTop) {
                return;
            }
            this.rememberNavigationPosition();
            this.focusNavigationPath();
            return;
        }

        const openedPath = this.columnPaths[columnIndex];
        const parentPath = this.columnPaths[columnIndex - 1];
        if (this.lastFocusedRow?.area === "column" && this.lastFocusedRow.columnIndex === columnIndex) {
            this.childColumnSelections.set(parentPath, {
                childPath: openedPath,
                itemPath: this.lastFocusedRow.path,
                kind: this.lastFocusedRow.kind
            });
        }
        this.columnPaths = this.columnPaths.slice(0, columnIndex);
        this.activeColumnIndex = columnIndex - 1;
        this.refresh();
        const previousColumn = this.columnsEl.querySelector<HTMLElement>(
            `.fcn-column[data-fcn-column="${columnIndex - 1}"]`
        );
        const previousFolderRow = Array.from(previousColumn?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(row => row.dataset.fcnKind === "folder" && row.dataset.fcnPath === openedPath);
        this.ensureColumnVisible(columnIndex - 1);
        (previousFolderRow ?? previousColumn?.querySelector<HTMLElement>('[data-fcn-row="column"]'))?.focus();
    }

    private collapseVerticalTreeLevel(columnIndex: number): boolean {
        if (!this.isVerticalTreeColumn(columnIndex) || this.columnPaths.length <= columnIndex + 1) {
            return false;
        }
        const collapsedPath = this.columnPaths[this.columnPaths.length - 1];
        if (this.verticalTreeExpandedPaths.has(collapsedPath)) {
            this.removeVerticalTreeExpansion(collapsedPath);
            this.activeColumnIndex = columnIndex;
            this.refresh();
            this.focusFolderPath(collapsedPath, columnIndex);
            return true;
        }

        const parentPath = this.columnPaths[this.columnPaths.length - 2];
        this.columnPaths = this.columnPaths.slice(0, -1);
        if (parentPath === this.columnPaths[columnIndex]) {
            this.activeColumnIndex = columnIndex - 1;
            this.refresh();
            const parentColumn = this.columnsEl.querySelector<HTMLElement>(
                `.fcn-column[data-fcn-column="${columnIndex - 1}"]`
            );
            const parentRow = Array.from(parentColumn?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
                .find(row => row.dataset.fcnKind === "folder" && row.dataset.fcnPath === parentPath);
            this.ensureColumnVisible(columnIndex - 1);
            (parentRow ?? parentColumn?.querySelector<HTMLElement>('[data-fcn-row="column"]'))?.focus();
            return true;
        }
        this.selectedFilePath = null;
        this.activeColumnIndex = columnIndex;
        this.refresh();
        this.focusFolderPath(parentPath ?? collapsedPath, columnIndex);
        return true;
    }

    private isFolderSelected(path: string, columnIndex: number): boolean {
        return this.isVerticalTreeColumn(columnIndex)
            ? this.columnPaths[this.columnPaths.length - 1] === path
            : this.columnPaths[columnIndex + 1] === path;
    }

    private focusFirstColumnItem(columnIndex: number, revealFocus = true): void {
        this.activeColumnIndex = columnIndex;
        if (revealFocus) this.ensureColumnVisible(columnIndex);
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        const firstItem = Array.from(column?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(row => row.dataset.fcnKind !== "special");
        if (firstItem) {
            firstItem.focus({ preventScroll: !revealFocus });
        } else {
            this.containerEl.focus({ preventScroll: !revealFocus });
        }
    }

    /** Explicit mouse gesture: reveal only horizontally, without changing focus. */
    private revealColumnHorizontally(column: HTMLElement): void {
        const viewport = this.columnsEl.getBoundingClientRect();
        const rect = column.getBoundingClientRect();
        let left = this.columnsEl.scrollLeft;
        if (rect.width > this.columnsEl.clientWidth || rect.left < viewport.left) {
            left += rect.left - viewport.left;
        } else if (rect.right > viewport.left + this.columnsEl.clientWidth) {
            left += rect.right - viewport.left - this.columnsEl.clientWidth;
        } else {
            return;
        }
        // An oversized column cannot fit; align its beginning instead.
        this.columnsEl.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }

    /** Shared predicate keeps the parent-action icon and keyboard routing consistent. */
    private canReturnWithinCurrentColumn(columnIndex: number): boolean {
        if (!this.plugin.settings.openFoldersInCurrentColumn ||
            columnIndex + 1 < this.plugin.settings.currentColumnStart) return false;
        const path = this.columnPaths[columnIndex];
        const parent = this.plugin.getFolder(path)?.parent;
        const previous = columnIndex > 0 ? this.columnPaths[columnIndex - 1] : null;
        return Boolean(parent && path !== this.navigationBasePath && parent.path !== previous);
    }

    /** Return through skipped ancestors before removing a horizontal column. */
    private returnWithinCurrentColumn(columnIndex: number, focus = false): boolean {
        if (!this.canReturnWithinCurrentColumn(columnIndex)) return false;
        const path = this.columnPaths[columnIndex];
        const parent = this.plugin.getFolder(path)?.parent;
        if (!parent) return false;
        this.columnPaths = [...this.columnPaths.slice(0, columnIndex), parent.path];
        this.activeColumnIndex = columnIndex;
        this.selectedFilePath = null;
        this.refresh();
        if (focus) {
            // Returning selects the folder we just left, rather than jumping to
            // an unrelated first sibling or scrolling horizontally to another column.
            this.focusFolderPath(path, columnIndex, false);
        }
        return true;
    }

    private ensureColumnVisible(columnIndex: number): void {
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        if (!column) {
            return;
        }

        const containerRect = this.columnsEl.getBoundingClientRect();
        const columnRect = column.getBoundingClientRect();
        const viewLeft = this.columnsEl.scrollLeft;
        const viewRight = viewLeft + this.columnsEl.clientWidth;
        const columnLeft = columnRect.left - containerRect.left + this.columnsEl.scrollLeft;
        const columnRight = columnRect.right - containerRect.left + this.columnsEl.scrollLeft;
        const columnWidth = columnRight - columnLeft;
        if (columnWidth >= this.columnsEl.clientWidth) {
            if (columnRight <= viewLeft) {
                this.columnsEl.scrollLeft = Math.max(0, columnRight - this.columnsEl.clientWidth);
            } else if (columnLeft >= viewRight) {
                this.columnsEl.scrollLeft = columnLeft;
            }
            return;
        }
        if (columnLeft < viewLeft) {
            this.columnsEl.scrollLeft = columnLeft;
        } else if (columnRight > viewRight) {
            this.columnsEl.scrollLeft = Math.max(0, columnRight - this.columnsEl.clientWidth);
        }
    }

    private ensureRowVisibleVertically(row: HTMLElement): void {
        const list = row.closest<HTMLElement>(".fcn-column-list");
        if (!list) {
            return;
        }
        const listRect = list.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        if (rowRect.top < listRect.top) {
            list.scrollTop -= listRect.top - rowRect.top;
        } else if (rowRect.bottom > listRect.bottom) {
            list.scrollTop += rowRect.bottom - listRect.bottom;
        }
    }

    private focusFolderPath(path: string, columnIndex: number, revealFocus = true): void {
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        const row = Array.from(column?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(item => item.dataset.fcnKind === "folder" && item.dataset.fcnPath === path);
        if (row) {
            if (revealFocus) this.ensureColumnVisible(columnIndex);
            row.focus({ preventScroll: true });
            if (revealFocus) this.ensureRowVisibleVertically(row);
        }
    }

    private focusRememberedChildItem(
        columnIndex: number,
        selection: { childPath: string; itemPath: string; kind?: string }
    ): void {
        const column = this.columnsEl.querySelector<HTMLElement>(`.fcn-column[data-fcn-column="${columnIndex}"]`);
        const row = Array.from(column?.querySelectorAll<HTMLElement>('[data-fcn-row="column"]') ?? [])
            .find(item => item.dataset.fcnPath === selection.itemPath && item.dataset.fcnKind === selection.kind);
        if (row) {
            this.ensureColumnVisible(columnIndex);
            row.focus();
            this.ensureRowVisibleVertically(row);
            return;
        }
        this.focusFirstColumnItem(columnIndex);
    }

    private showNavigationMenu(event: MouseEvent): void {
        event.preventDefault();
        const menu = new Menu();
        menu.addItem(item => item.setTitle(t("刷新文件列表")).setIcon("refresh-cw").onClick(() => this.refresh()));
        menu.showAtMouseEvent(event);
    }
}

class FolderColumnNavigatorSettingTab extends PluginSettingTab {
    private readonly plugin: FolderColumnNavigatorPlugin;

    constructor(app: FolderColumnNavigatorPlugin["app"], plugin: FolderColumnNavigatorPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return this.createSettingDefinitions();
    }

    /** After the one-time layout-ready update, background event batches only
     * rebuild definitions for a visible settings page. Opening a declarative
     * tab alone renders its cached definitions; it does not re-evaluate them. */
    updateIfVisible(): void {
        if (this.containerEl?.isConnected && this.containerEl.getClientRects().length > 0) this.refreshSettingsTab();
    }

    getControlValue(key: string): unknown {
        return this.readControlValue(key);
    }

    async setControlValue(key: string, value: unknown): Promise<void> {
        await this.applyControlValue(key, value);
    }

    private refreshSettingsTab(): void {
        preserveSettingsScroll(this.containerEl, () => this.update());
    }

    /** Render the custom-folder marker as an icon while keeping its path searchable. */
    private createCustomFolderDescription(path: string): DocumentFragment {
        const fragment = document.createDocumentFragment();
        const description = document.createElement("span");
        description.addClass("fcn-settings-list-description");
        const icon = document.createElement("span");
        icon.addClass("fcn-settings-list-description-icon");
        icon.setAttribute("aria-label", t("自定义目录"));
        setIcon(icon, "bookmark");
        description.append(icon, document.createTextNode(path));
        fragment.append(description);
        return fragment;
    }

    private createSettingDefinitions(): SettingDefinitionItem[] {
        return [
            {
                type: "page",
                name: t("导航"),
                desc: t("一级目录排序、布局和自定义目录。"),
                items: [
                    {
                        name: t("一级目录置顶展示"),
                        desc: t("将一级目录放到顶部标签区域，下面保留当前目录的多级展开区域。"),
                        control: { type: "toggle", key: "showRootFoldersAtTop" }
                    },
                    {
                        name: t("顶部默认展示行数"),
                        desc: t("顶部一级目录超过这个行数后，点击展开按钮查看更多目录。"),
                        visible: () => this.plugin.settings.showRootFoldersAtTop,
                        control: {
                            type: "slider",
                            key: "rootFolderVisibleRows",
                            min: 1,
                            max: 8,
                            step: 1,
                            displayFormat: value => t("{0} 行", [value])
                        }
                    },
                    {
                        name: t("深层目录纵向展开"),
                        desc: t("开启后，超过最大水平列数的目录会在最后一列按树形垂直展开。"),
                        control: { type: "toggle", key: "verticalTreeEnabled" }
                    },
                    {
                        name: t("点击目录在当前列打开"),
                        desc: t("从指定列开始，单击目录以其内容替换当前列，不再新增右侧列；优先于纵向展开。默认开启。"),
                        control: { type: "toggle", key: "openFoldersInCurrentColumn" }
                    },
                    {
                        name: t("打开目录后的横向定位"),
                        desc: t("点击或 Enter 展开新列时，选择靠左定位的列，或将新展开列靠右显示。保留左侧 1/2 列表示将操作列前面的第 1/2 列靠左；不足时从首列开始。默认当前操作列靠左；左侧一级目录栏保持可见。上下方向键、当前列打开和纵向展开不触发。"),
                        control: { type: "dropdown", key: "columnClickAlignment", options: COLUMN_CLICK_ALIGNMENT_OPTIONS }
                    },
                    {
                        name: t("当前列打开起始列"),
                        desc: t("按文件列表从左到右计数，默认第 3 列；Enter 与点击共用，右方向键保留展开行为。"),
                        visible: () => this.plugin.settings.openFoldersInCurrentColumn,
                        control: { type: "slider", key: "currentColumnStart", min: 1, max: 8, step: 1,
                            displayFormat: value => t("第 {0} 列", [value]) }
                    },
                    {
                        name: t("最大水平列数"),
                        desc: t("保留的水平目录列数量，超过后改为纵向树形展开。默认 4 列。"),
                        visible: () => this.plugin.settings.verticalTreeEnabled,
                        control: {
                            type: "slider",
                            key: "verticalTreeMaxColumns",
                            min: MIN_VERTICAL_TREE_COLUMNS,
                            max: MAX_VERTICAL_TREE_COLUMNS,
                            step: 1,
                            displayFormat: value => t("{0} 列", [value])
                        }
                    },
                    {
                        name: t("展开时折叠兄弟目录"),
                        desc: t("开启后，展开目录时自动收起同级已展开目录；默认保留兄弟目录。"),
                        visible: () => this.plugin.settings.verticalTreeEnabled,
                        control: { type: "toggle", key: "verticalTreeCollapseSiblings" }
                    },
                    {
                        name: t("添加自定义目录"),
                        desc: t("例如：工作/项目，路径必须存在于当前仓库。"),
                        render: setting => {
                            let inputValue = "";
                            let inputEl: HTMLInputElement | null = null;
                            setting.addText(text => {
                                inputEl = text.inputEl;
                                return text
                                    .setPlaceholder(t("工作/项目"))
                                    .onChange(value => {
                                        inputValue = value;
                                    });
                            });
                            const folderInputEl = inputEl as unknown as HTMLInputElement;
                            new FolderPathInputSuggest(this.plugin.app, folderInputEl, folder => {
                                inputValue = folder.path;
                                folderInputEl.value = folder.path;
                                folderInputEl.dispatchEvent(new Event("input", { bubbles: true }));
                            });
                            folderInputEl.addEventListener("keydown", (event: KeyboardEvent) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    void this.plugin.addCustomFolder(inputValue).then(added => {
                                        if (added) {
                                            this.refreshSettingsTab();
                                        }
                                    });
                                }
                            });
                            setting
                                .addButton(button => button.setButtonText(t("添加")).setCta().onClick(() => {
                                    void this.plugin.addCustomFolder(inputValue).then(added => {
                                        if (added) {
                                            this.refreshSettingsTab();
                                        }
                                    });
                                }));
                        }
                    },
                    {
                        type: "list",
                        heading: t("一级目录与自定义目录"),
                        desc: t("拖动左侧手柄调整一级目录和自定义目录的显示顺序。"),
                        emptyState: t("还没有可展示的目录。"),
                        items: this.plugin.getNavigationSettingsEntries().map(entry => ({
                            name: entry.name,
                            desc: entry.kind === "custom"
                                ? this.createCustomFolderDescription(entry.path)
                                : entry.path,
                            render: setting => {
                                if (entry.kind === "root-folder") {
                                    setting
                                        .addExtraButton(button => button
                                            .setIcon(this.plugin.settings.hiddenRootPaths.includes(entry.path) ? "eye" : "eye-off")
                                            .setTooltip(this.plugin.settings.hiddenRootPaths.includes(entry.path) ? t("显示一级目录") : t("隐藏一级目录"))
                                            .onClick(() => void this.plugin.toggleHiddenRoot(entry.path).then(() => this.refreshSettingsTab())));
                                    return;
                                }
                                setting
                                    .addText(text => text
                                        .setPlaceholder(t("显示名称"))
                                        .setValue(this.plugin.settings.customFolderNames[entry.path] ?? "")
                                        .onChange(value => void this.plugin.updateCustomFolderDisplayName(entry.path, value)))
                                    .addExtraButton(button => button
                                        .setIcon("trash")
                                        .setTooltip(t("移除自定义目录"))
                                        .onClick(() => void this.plugin.removeCustomFolder(entry.path).then(() => this.refreshSettingsTab())));
                            }
                        })),
                        onReorder: (oldIndex, newIndex) => {
                            const entries = this.plugin.getNavigationSettingsEntries();
                            const reordered = [...entries];
                            const [moved] = reordered.splice(oldIndex, 1);
                            if (!moved) {
                                return;
                            }
                            reordered.splice(newIndex, 0, moved);
                            void this.plugin.reorderNavigationEntries(reordered.map(entry => entry.path)).then(() => this.refreshSettingsTab());
                        }
                    }
                ]
            },
            {
                type: "page",
                name: t("显示"),
                desc: t("名称排版、条目详情与图标。"),
                items: [
                    {
                        type: "group",
                        heading: t("主题"),
                        items: [
                            {
                                name: t("主题风格"),
                                desc: t("立即应用到导航、文件树、分组、日历、按钮和右键菜单；插件保存的选择会在启动时稳定恢复。"),
                                control: {
                                    type: "dropdown",
                                    key: "themeStyle",
                                    options: {
                                        simple: t("简洁分格（默认）"),
                                        colorful: t("彩色风格"),
                                        journal: t("手帐风格")
                                    }
                                }
                            },
                            {
                                name: t("彩色配色"),
                                desc: t("为彩色风格切换一套协调的目录、分组、菜单和日历强调色。"),
                                visible: () => this.plugin.settings.themeStyle === "colorful",
                                control: {
                                    type: "dropdown",
                                    key: "colorfulPalette",
                                    options: COLORFUL_PALETTE_LABELS
                                }
                            },
                            {
                                name: t("彩虹目录"),
                                desc: t("按目录分配不同颜色，默认开启；关闭后移除目录背景渐变和彩色装饰条，顶部标签和分组使用统一强调色。"),
                                visible: () => this.plugin.settings.themeStyle === "colorful",
                                control: { type: "toggle", key: "rainbowFolders" }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("浮层"),
                        items: [
                            {
                                name: t("右键菜单背景不透明度"),
                                desc: t("只调整菜单底色，不影响文字和图标。数值越低透出背景越多；默认 70%。"),
                                control: {
                                    type: "slider",
                                    key: "contextMenuOpacity",
                                    min: MIN_OVERLAY_OPACITY,
                                    max: MAX_OVERLAY_OPACITY,
                                    step: 5,
                                    displayFormat: value => `${value}%`
                                }
                            },
                            {
                                name: t("悬浮预览背景不透明度"),
                                desc: t("只调整预览窗口底色，不影响预览内容。数值越低透出背景越多；默认 70%。"),
                                visible: () => this.plugin.settings.enableHoverPreview,
                                control: {
                                    type: "slider",
                                    key: "hoverPreviewOpacity",
                                    min: MIN_OVERLAY_OPACITY,
                                    max: MAX_OVERLAY_OPACITY,
                                    step: 5,
                                    displayFormat: value => `${value}%`
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("文字与布局"),
                        items: [
                            {
                                name: t("显示条目分割线"),
                                desc: t("显示文件、目录条目之间的横向分割线；关闭不影响列边界和分组标题。"),
                                control: { type: "toggle", key: "showItemSeparators" }
                            },
                            {
                                name: t("一级目录名称字号"),
                                desc: t("调整左侧模式下一级目录的文字大小。顶部目录标签使用“文件树名称字号”。"),
                                control: this.itemFontSlider("rootFolderFontSize")
                            },
                            {
                                name: t("文件树名称字号"),
                                desc: t("调整文件树中目录和文件名称；顶部模式下也用于一级目录标签。"),
                                control: this.itemFontSlider("fileNameFontSize")
                            },
                            {
                                name: t("长名称自动换行"),
                                desc: t("目录和文件名称超出列宽时换行显示；关闭后以省略号截断。"),
                                control: { type: "toggle", key: "wrapItemNames" }
                            },
                            {
                                name: t("名称最大行数"),
                                desc: t("达到最大行数后截断，避免单个条目占用过多高度。默认 2 行。"),
                                visible: () => this.plugin.settings.wrapItemNames,
                                control: {
                                    type: "slider",
                                    key: "wrapItemNameMaxLines",
                                    min: MIN_ITEM_NAME_WRAP_LINES,
                                    max: MAX_ITEM_NAME_WRAP_LINES,
                                    step: 1,
                                    displayFormat: value => t("{0} 行", [value])
                                }
                            },
                            {
                                name: t("文件树名称左对齐"),
                                desc: t("文件未显示图标而文件夹显示图标时，为文件保留图标位置，使目录和文件名称左对齐。"),
                                control: { type: "toggle", key: "alignFileTreeNames" }
                            },
                            {
                                name: t("隐藏文件后缀名"),
                                desc: t("文件列表只显示文件基础名称；右侧类型缩写仍由“显示条目元信息”控制。"),
                                control: { type: "toggle", key: "hideFileExtensions" }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("条目详情"),
                        items: [
                            {
                                name: t("显示条目元信息"),
                                desc: t("在目录右侧显示子文件和子目录数量，在文件右侧显示文件类型。"),
                                control: { type: "toggle", key: "showItemMetadata" }
                            },
                            {
                                name: t("文件属性名称"),
                                desc: t("每行一个 Frontmatter 属性。展示所有有值的属性，作为文件名称下方的次级信息。"),
                                control: {
                                    type: "textarea",
                                    key: "fileMetadataKeysText",
                                    placeholder: "status\nproject"
                                }
                            },
                            {
                                name: t("展示属性名"),
                                desc: t("在文件和文件夹笔记的属性值前显示属性名；默认只显示属性值。"),
                                control: { type: "toggle", key: "showMetadataNames" }
                            },
                            {
                                name: t("一级目录使用属性作为名称"),
                                desc: t("用一级目录（包括自定义目录）对应文件夹笔记的属性替换显示名称。"),
                                control: { type: "toggle", key: "useRootFolderPropertyNames" }
                            },
                            {
                                name: t("目录树使用属性作为名称"),
                                desc: t("用目录对应文件夹笔记的属性替换文件树中的目录名称。"),
                                control: { type: "toggle", key: "useFolderTreePropertyNames" }
                            },
                            {
                                name: t("文件使用属性作为名称"),
                                desc: t("用文件自身属性替换文件名称；属性为数组时取第一个值。"),
                                control: { type: "toggle", key: "useFilePropertyNames" }
                            },
                            {
                                name: t("名称属性"),
                                desc: t("以上开关读取的属性名称，默认 aliases。"),
                                visible: () => this.plugin.settings.useRootFolderPropertyNames ||
                                    this.plugin.settings.useFolderTreePropertyNames ||
                                    this.plugin.settings.useFilePropertyNames,
                                control: {
                                    type: "text",
                                    key: "itemDisplayProperty",
                                    placeholder: "aliases"
                                }
                            },
                            {
                                name: t("文件日期"),
                                desc: t("作为文件名称下方的次级信息展示。"),
                                control: {
                                    type: "dropdown",
                                    key: "fileDateDisplay",
                                    options: { none: t("不显示"), created: t("创建日期"), modified: t("修改日期") }
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("交互"),
                        items: [
                            {
                                name: t("启用悬浮预览"),
                                desc: t("鼠标停留在文件或目录上时显示内容预览。"),
                                control: { type: "toggle", key: "enableHoverPreview" }
                            },
                            {
                                name: t("悬浮预览文件夹笔记"),
                                desc: t("鼠标停留在目录上时，预览该目录识别到的文件夹笔记。"),
                                visible: () => this.plugin.settings.enableHoverPreview,
                                control: { type: "toggle", key: "hoverPreviewFolderNotes" }
                            },
                            {
                                name: t("悬浮预览延迟"),
                                desc: t("鼠标停留在文件或文件夹笔记上多久后显示预览；范围 350ms–2s，默认 500ms。"),
                                visible: () => this.plugin.settings.enableHoverPreview,
                                control: {
                                    type: "slider",
                                    key: "hoverPreviewDelayMs",
                                    min: MIN_HOVER_PREVIEW_DELAY_MS,
                                    max: MAX_HOVER_PREVIEW_DELAY_MS,
                                    step: 50,
                                    displayFormat: value => `${value}ms`
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("分组"),
                        items: [
                            {
                                name: t("启用目录和文件分组"),
                                desc: t("按指定属性分组；目录读取文件夹笔记中的属性。每组内部继续使用当前排序规则。"),
                                control: { type: "toggle", key: "groupItems" }
                            },
                            {
                                name: t("分组属性"),
                                desc: t("填写 Frontmatter 属性名，例如 category 或 project。支持逗号分隔值或 YAML 数组；普通多值只取第一个，只要任一值命中归档名称就归入“归档”。没有值的条目归入“其他”，并排在普通分组之后、归档之前。"),
                                visible: () => this.plugin.settings.groupItems,
                                control: {
                                    type: "text",
                                    key: "groupProperty",
                                    placeholder: "category"
                                }
                            },
                            {
                                name: t("归档分组名称"),
                                desc: t("每行一个用于识别归档的属性值，默认 archive；匹配后统一显示为“归档”，固定在底部并默认折叠。"),
                                visible: () => this.plugin.settings.groupItems,
                                control: {
                                    type: "textarea",
                                    key: "groupArchiveNamesText",
                                    placeholder: "archive\narchived"
                                }
                            },
                            {
                                name: t("分组顺序"),
                                desc: t("仅改变分组之间的顺序，不改变组内条目顺序。"),
                                visible: () => this.plugin.settings.groupItems,
                                control: {
                                    type: "dropdown",
                                    key: "groupSortDirection",
                                    options: { asc: t("升序"), desc: t("倒序") }
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("图标"),
                        items: [
                            {
                                name: t("文件夹图标"),
                                desc: t("可显示文件夹、右箭头（>）或完全隐藏。横向多列浏览保持静态图标；仅垂直树展开时切换打开状态或向下箭头。"),
                                control: {
                                    type: "dropdown",
                                    key: "folderIconStyle",
                                    options: { folder: t("文件夹"), chevron: t("右箭头（>）"), none: t("不显示") }
                                }
                            },
                            {
                                name: t("文件图标"),
                                desc: t("可保留通用文件图标、按常见文件类型显示图标或完全隐藏。"),
                                control: {
                                    type: "dropdown",
                                    key: "fileIconStyle",
                                    options: { file: t("通用文件"), type: t("按文件类型"), none: t("不显示") }
                                }
                            }
                        ]
                    }
                ]
            },
            {
                type: "page",
                name: t("文件夹笔记"),
                desc: t("识别文件夹笔记、优先排序并展示其属性。"),
                items: [
                    {
                        name: t("启用文件夹笔记"),
                        desc: t("识别后的文件会使用书签图标并排在当前目录最前面；文件夹可显示该笔记的属性。"),
                        control: { type: "toggle", key: "showFolderNotes" }
                    },
                    {
                        name: t("直属同名文件"),
                        desc: t("将文件夹直属、且基础名称与文件夹同名的文件识别为文件夹笔记，优先级最高。"),
                        visible: () => this.plugin.settings.showFolderNotes,
                        control: { type: "toggle", key: "folderNoteMatchFolderName" }
                    },
                    {
                        name: t("指定名称文件"),
                        desc: t("仅在不存在直属同名文件时，使用下方指定名称匹配文件夹笔记。"),
                        visible: () => this.plugin.settings.showFolderNotes,
                        control: { type: "toggle", key: "folderNoteMatchSpecialName" }
                    },
                    {
                        name: t("指定文件名"),
                        desc: t("每行一个不含后缀名的文件名；默认包含 首页、Readme、Home，不区分英文大小写。"),
                        visible: () => this.plugin.settings.showFolderNotes && this.plugin.settings.folderNoteMatchSpecialName,
                        control: {
                            type: "textarea",
                            key: "folderNoteSpecialNamesText",
                            placeholder: t("首页\nReadme\nHome")
                        }
                    },
                    {
                        name: t("文件夹笔记属性名称"),
                        desc: t("每行一个 Frontmatter 属性。目录项会展示所有有值的属性，作为目录名称下方的次级信息。"),
                        visible: () => this.plugin.settings.showFolderNotes,
                        control: {
                            type: "textarea",
                            key: "folderNoteMetadataKeysText",
                            placeholder: "status\nsummary"
                        }
                    }
                ]
            },
            {
                type: "page",
                name: t("高级"),
                desc: t("隐藏规则、列宽与右键菜单。"),
                items: [
                    {
                        name: t("隐藏规则"),
                        desc: t("每行一条相对仓库根目录的 Glob 规则，支持 *、?、**。例如：附件/**、**/*.tmp、草稿/*.md；命中目录会同时隐藏其子项。"),
                        control: {
                            type: "textarea",
                            key: "hiddenPatternsText",
                            placeholder: t("附件/**\n**/*.tmp")
                        }
                    },
                    {
                        name: t("文件列最小宽度"),
                        desc: t("拖动文件列时允许缩小到的最小宽度，默认 120px。"),
                        control: this.columnWidthSlider("columnMinWidth")
                    },
                    {
                        name: t("文件列最大宽度"),
                        desc: t("拖动文件列时允许放大到的最大宽度，默认 400px。"),
                        control: this.columnWidthSlider("columnMaxWidth")
                    },
                    {
                        name: t("显示扩展菜单项"),
                        desc: t("关闭后仅显示本插件自带的右键操作，不再触发 file-menu 扩展事件添加的菜单项。"),
                        control: { type: "toggle", key: "showExtensionMenuItems" }
                    }
                ]
            },
            {
                type: "page",
                name: t("日历"),
                desc: t("设置日历位置、范围、视图和日期匹配规则。多条规则命中同一文件只会显示一次。"),
                items: [
                    {
                        type: "group",
                        heading: t("展示"),
                        items: [
                            {
                                name: t("在文件列表底部展示日历"),
                                desc: t("关闭后不在目录文件列表底部显示日历；独立日历视图始终可通过命令面板中的“打开独立日历视图”打开。"),
                                control: { type: "toggle", key: "showCalendarAtBottom" }
                            },
                            {
                                name: t("命中文件显示图标"),
                                desc: t("控制独立日历下方命中文件列表左侧是否显示文件图标。"),
                                control: { type: "toggle", key: "calendarShowFileIcons" }
                            },
                            {
                                name: t("单个匹配时直接打开文件"),
                                desc: t("日期只匹配一个文件时直接打开；在独立日历视图中，命中文件列表仍会保留展示。"),
                                control: { type: "toggle", key: "calendarOpenSingleMatch" }
                            },
                            {
                                name: t("限定查找目录"),
                                desc: t("每行一个相对仓库根目录的目录。留空则查找整个仓库；只会匹配这些目录及其子目录中的文件。"),
                                control: {
                                    type: "textarea",
                                    key: "calendarSearchPathsText",
                                    placeholder: t("项目/周报\n归档")
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("匹配规则"),
                        items: [
                    {
                        name: t("按创建日期匹配"),
                        desc: t("匹配文件的创建日期（ctime）。"),
                        control: { type: "toggle", key: "calendarMatchCreatedDate" }
                    },
                    {
                        name: t("按修改日期匹配"),
                        desc: t("匹配文件的修改日期（mtime）。"),
                        control: { type: "toggle", key: "calendarMatchModifiedDate" }
                    },
                    {
                        name: t("按文件属性匹配"),
                        desc: t("读取指定属性的值。支持 YYYY-MM-DD、YYYY/MM/DD、YYYY.MM.DD 和 YYYY年M月D日；属性值中包含日期也能匹配。"),
                        control: { type: "toggle", key: "calendarMatchFrontmatter" }
                    },
                    {
                        name: t("日期属性名称"),
                        desc: t("每行一个文件属性名称。默认包含 updated、created、创建日期、修改日期和 date。"),
                        visible: () => this.plugin.settings.calendarMatchFrontmatter,
                        control: {
                            type: "textarea",
                            key: "calendarFrontmatterKeysText",
                            placeholder: t("updated\ncreated\n创建日期")
                        }
                    },
                    {
                        name: t("按文件名匹配"),
                        desc: t("匹配不含扩展名的文件名。日期格式可使用 YYYY、MM、DD；* 表示任意字符。"),
                        control: { type: "toggle", key: "calendarMatchFilename" }
                    },
                    {
                        name: t("文件名日期格式"),
                        desc: t("每行一条，例如 YYYYMMDD、YYYY年MM月DD日、YYYY-MM-DD*。无 * 时要求文件名完全相同。"),
                        visible: () => this.plugin.settings.calendarMatchFilename,
                        control: {
                            type: "textarea",
                            key: "calendarFilenamePatternsText",
                            placeholder: t("YYYYMMDD\nYYYY年MM月DD日\nYYYY-MM-DD*")
                        }
                    },
                    {
                        name: t("命中文件类型"),
                        desc: t("每行一个文件后缀名（不含点号），例如 md、pdf、canvas。留空则匹配所有文件类型。"),
                        control: {
                            type: "textarea",
                            key: "calendarFileExtensionsText",
                            placeholder: "md\ncanvas\nbase"
                        }
                    }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("中国大陆节假日与调休"),
                        items: [
                            { name: t("显示节假日"), desc: t("展示周末、节假日的休/班与名称；调休上班优先显示班。关闭仅隐藏标记，不影响工作日积木计算。"), control: { type: "toggle", key: "calendarShowHolidays" } },
                            { name: t("允许联网更新"), desc: t("默认关闭。开启后可手动从 raw.githubusercontent.com 下载公开年度数据，不上传笔记内容。"), control: { type: "toggle", key: "holidayOnlineUpdate" } },
                            {
                                name: t("离线数据与更新"),
                                render: setting => {
                                    const cache = this.plugin.settings.holidayCache;
                                    const dates = Object.values(cache).map(entry => entry.updatedAt).sort();
                                    setting.setDesc(t("已收录：{0} 年。来源：holiday-cn（国务院公告整理，MIT）。{1}跨年规则建议同时更新相邻年份；未发布或失败时保留旧数据。", [this.plugin.holidays.availableYears.join(", "), dates.length ? t("最近更新：{0}。", [new Date(dates[dates.length - 1]).toLocaleString(calendarLocale())]) : t("尚无联网更新记录。")]));
                                    let year = String(new Date().getFullYear());
                                    setting.addText(text => text.setValue(year).setPlaceholder(t("更新年份")).onChange(value => { year = value; }));
                                    setting.addButton(button => button.setButtonText(t("更新该年数据")).setDisabled(!this.plugin.settings.holidayOnlineUpdate).onClick(() => {
                                        button.setDisabled(true);
                                        void this.plugin.updateHolidayData(Number(year)).then(() => {
                                            new Notice(t("{0} 年节假日数据已更新。", [year]));
                                            this.refreshSettingsTab();
                                        }).catch((error: unknown) => {
                                            new Notice(error instanceof Error ? error.message : t("更新失败，已保留离线数据。"));
                                            button.setDisabled(!this.plugin.settings.holidayOnlineUpdate);
                                        });
                                    }));
                                }
                            }
                        ]
                    },
                    {
                        type: "group",
                        heading: t("创建每日笔记"),
                        items: [{
                            name: t("创建规则"),
                            render: setting => {
                                setting.settingEl.addClass("fcn-daily-setting");
                                renderDailyNoteEditor(setting.settingEl, this.plugin.settings.dailyNote, async config => {
                                    await this.plugin.saveDailyNoteConfig(config);
                                }, input => { new FolderPathInputSuggest(this.app, input, folder => {
                                    input.value = folder.path;
                                    input.dispatchEvent(new Event("input", { bubbles: true }));
                                }); }, this.app, date => this.plugin.holidays.lastWorkdayOfWeek(date));
                            }
                        }]
                    }
                ]
            }
        ];
    }

    private readControlValue(key: string): unknown {
        if (key === "hiddenPatternsText") {
            return this.plugin.settings.hiddenPatterns.join("\n");
        }
        if (key === "calendarFrontmatterKeysText") {
            return this.plugin.settings.calendarFrontmatterKeys.join("\n");
        }
        if (key === "calendarSearchPathsText") {
            return this.plugin.settings.calendarSearchPaths.join("\n");
        }
        if (key === "calendarFilenamePatternsText") {
            return this.plugin.settings.calendarFilenamePatterns.join("\n");
        }
        if (key === "calendarFileExtensionsText") {
            return this.plugin.settings.calendarFileExtensions.join("\n");
        }
        if (key === "folderNoteSpecialNamesText") {
            return this.plugin.settings.folderNoteSpecialNames.join("\n");
        }
        if (key === "folderNoteMetadataKeysText") {
            return this.plugin.settings.folderNoteMetadataKeys.join("\n");
        }
        if (key === "fileMetadataKeysText") {
            return this.plugin.settings.fileMetadataKeys.join("\n");
        }
        if (key === "groupArchiveNamesText") {
            return this.plugin.settings.groupArchiveNames.join("\n");
        }
        return this.plugin.settings[key as keyof FolderColumnNavigatorSettings];
    }

    private async applyControlValue(key: string, value: unknown): Promise<void> {
        switch (key) {
            case "calendarShowHolidays":
            case "holidayOnlineUpdate":
                this.plugin.settings[key] = Boolean(value);
                await this.plugin.saveData(this.plugin.settings);
                this.plugin.refreshHolidayUi();
                this.refreshSettingsTab();
                return;
            case "rainbowFolders":
                this.plugin.settings.rainbowFolders = Boolean(value);
                this.plugin.applyThemeStyle();
                break;
            case "themeStyle":
                if (isThemeStyle(value)) {
                    await this.plugin.updateThemeStyle(value);
                }
                return;
            case "colorfulPalette":
                if (isColorfulPalette(value)) {
                    await this.plugin.updateColorfulPalette(value);
                }
                return;
            case "showRootFoldersAtTop":
            case "verticalTreeEnabled":
            case "openFoldersInCurrentColumn":
            case "verticalTreeCollapseSiblings":
            case "wrapItemNames":
            case "showItemSeparators":
            case "showMetadataNames":
            case "enableHoverPreview":
            case "hoverPreviewFolderNotes":
            case "useRootFolderPropertyNames":
            case "useFolderTreePropertyNames":
            case "useFilePropertyNames":
            case "alignFileTreeNames":
            case "showFolderNotes":
            case "folderNoteMatchFolderName":
            case "folderNoteMatchSpecialName":
            case "hideFileExtensions":
            case "showItemMetadata":
            case "showExtensionMenuItems":
            case "calendarMatchCreatedDate":
            case "calendarMatchModifiedDate":
            case "calendarMatchFrontmatter":
            case "calendarMatchFilename":
            case "showCalendarAtBottom":
            case "calendarShowFileIcons":
            case "calendarOpenSingleMatch":
            case "groupItems":
                this.plugin.settings[key] = Boolean(value);
                break;
            case "hoverPreviewDelayMs":
                this.plugin.settings.hoverPreviewDelayMs = clampHoverPreviewDelay(value);
                break;
            case "contextMenuOpacity":
                this.plugin.settings.contextMenuOpacity = clampOverlayOpacity(value);
                this.plugin.applyOverlayOpacity();
                break;
            case "hoverPreviewOpacity":
                this.plugin.settings.hoverPreviewOpacity = clampOverlayOpacity(value);
                this.plugin.applyOverlayOpacity();
                break;
            case "rootFolderVisibleRows":
                this.plugin.settings.rootFolderVisibleRows = Math.max(1, Math.min(8, Math.round(Number(value))));
                break;
            case "verticalTreeMaxColumns":
                this.plugin.settings.verticalTreeMaxColumns = clampVerticalTreeColumns(value);
                break;
            case "currentColumnStart":
                this.plugin.settings.currentColumnStart = Math.max(1, Math.min(8, Math.round(Number(value)) || 2));
                break;
            case "columnClickAlignment":
                this.plugin.settings.columnClickAlignment = cleanColumnClickAlignment(value);
                break;
            case "wrapItemNameMaxLines":
                this.plugin.settings.wrapItemNameMaxLines = clampItemNameWrapLines(value);
                break;
            case "rootFolderFontSize":
                this.plugin.settings.rootFolderFontSize = clampItemFontSize(value, DEFAULT_ROOT_FOLDER_FONT_SIZE);
                break;
            case "fileNameFontSize":
                this.plugin.settings.fileNameFontSize = clampItemFontSize(value, DEFAULT_FILE_NAME_FONT_SIZE);
                break;
            case "folderIconStyle":
                if (isFolderIconStyle(value)) {
                    this.plugin.settings.folderIconStyle = value;
                }
                break;
            case "fileIconStyle":
                if (isFileIconStyle(value)) {
                    this.plugin.settings.fileIconStyle = value;
                }
                break;
            case "fileDateDisplay":
                if (isFileDateDisplay(value)) {
                    this.plugin.settings.fileDateDisplay = value;
                }
                break;
            case "itemDisplayProperty":
                this.plugin.settings.itemDisplayProperty = String(value).trim();
                break;
            case "groupProperty":
                this.plugin.settings.groupProperty = String(value).trim();
                break;
            case "groupArchiveNamesText":
                this.plugin.settings.groupArchiveNames = cleanTextList(String(value).split(/\r?\n/));
                break;
            case "groupSortDirection":
                if (isSortDirection(value)) {
                    this.plugin.settings.groupSortDirection = value;
                }
                break;
            case "hiddenPatternsText":
                this.plugin.settings.hiddenPatterns = cleanGlobPatternList(String(value).split(/\r?\n/));
                break;
            case "calendarFrontmatterKeysText":
                this.plugin.settings.calendarFrontmatterKeys = cleanCalendarRuleList(String(value).split(/\r?\n/));
                break;
            case "calendarSearchPathsText":
                this.plugin.settings.calendarSearchPaths = [...new Set(
                    String(value)
                        .split(/\r?\n/)
                        .map(normalizeFolderPath)
                        .filter(path => path !== ROOT_PATH)
                )];
                break;
            case "calendarFilenamePatternsText":
                this.plugin.settings.calendarFilenamePatterns = cleanCalendarRuleList(String(value).split(/\r?\n/));
                break;
            case "calendarFileExtensionsText":
                this.plugin.settings.calendarFileExtensions = cleanFileExtensionList(String(value).split(/\r?\n/));
                break;
            case "folderNoteSpecialNamesText":
                this.plugin.settings.folderNoteSpecialNames = cleanTextList(String(value).split(/\r?\n/));
                break;
            case "folderNoteMetadataKeysText":
                this.plugin.settings.folderNoteMetadataKeys = cleanTextList(String(value).split(/\r?\n/));
                break;
            case "fileMetadataKeysText":
                this.plugin.settings.fileMetadataKeys = cleanTextList(String(value).split(/\r?\n/));
                break;
            case "columnMinWidth": {
                const minimum = clampConfigurableColumnWidth(value, DEFAULT_COLUMN_MIN_WIDTH);
                this.plugin.settings.columnMinWidth = minimum;
                this.plugin.settings.columnMaxWidth = Math.max(minimum, this.plugin.settings.columnMaxWidth);
                break;
            }
            case "columnMaxWidth":
                this.plugin.settings.columnMaxWidth = Math.max(
                    this.plugin.settings.columnMinWidth,
                    clampConfigurableColumnWidth(value, DEFAULT_COLUMN_MAX_WIDTH)
                );
                break;
            default:
                return;
        }
        // This callback owns the single settings refresh. saveSettings normally
        // refreshes visible settings too; doing both duplicates custom renderers.
        await this.plugin.saveSettings(false);
        this.refreshSettingsTab();
    }

    private itemFontSlider(key: "rootFolderFontSize" | "fileNameFontSize") {
        return {
            type: "slider" as const,
            key,
            min: MIN_ITEM_FONT_SIZE,
            max: MAX_ITEM_FONT_SIZE,
            step: 1,
            displayFormat: (value: number) => `${value}px`
        };
    }

    private columnWidthSlider(key: "columnMinWidth" | "columnMaxWidth") {
        return {
            type: "slider" as const,
            key,
            min: MIN_CONFIGURABLE_COLUMN_WIDTH,
            max: MAX_CONFIGURABLE_COLUMN_WIDTH,
            step: 10,
            displayFormat: (value: number) => `${value}px`
        };
    }
}
