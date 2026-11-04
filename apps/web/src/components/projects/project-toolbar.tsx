import { ArrowsDownUp, ListBullets, MagnifyingGlass, SquaresFour } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  PROJECT_EDITOR_TYPE_VALUES,
  PROJECT_SEARCH_MAX_LENGTH,
  PROJECT_SORT_ORDER_VALUES,
  PROJECT_SORT_VALUES,
  type ProjectEditorType,
  type ProjectSort,
  type ProjectSortOrder,
  type ProjectView,
  projectEditorTypeLabelKey,
  projectSortLabelKey,
  projectSortOrderLabelKey,
} from "@/lib/project-list-view";

export interface ProjectToolbarProps {
  search: string;
  onSearchChange: (search: string) => void;
  sort: ProjectSort;
  order: ProjectSortOrder;
  onSortChange: (change: { sort: ProjectSort; order: ProjectSortOrder }) => void;
  view: ProjectView;
  onViewChange: (view: ProjectView) => void;
  editorType?: ProjectEditorType;
  onEditorTypeChange: (editorType?: ProjectEditorType) => void;
  total?: number;
  disabled?: boolean;
}

export function ProjectToolbar({
  search,
  onSearchChange,
  sort,
  order,
  onSortChange,
  view,
  onViewChange,
  editorType,
  onEditorTypeChange,
  total,
  disabled = false,
}: ProjectToolbarProps) {
  const { t } = useTranslation("projects");
  return (
    <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative min-w-0 flex-1">
        <MagnifyingGlass
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={search}
          maxLength={PROJECT_SEARCH_MAX_LENGTH}
          disabled={disabled}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={t("page.searchPlaceholder")}
          aria-label={t("page.searchPlaceholder")}
          className="h-10 bg-background pl-9"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 gap-2 px-3 text-sm"
              disabled={disabled}
              aria-label={t("page.typeFilterLabel")}
            >
              <span>
                {editorType ? t(projectEditorTypeLabelKey(editorType)) : t("page.typeAll")}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuRadioGroup
              value={editorType ?? "all"}
              onValueChange={(value) =>
                onEditorTypeChange(value === "all" ? undefined : (value as ProjectEditorType))
              }
            >
              <DropdownMenuRadioItem value="all">{t("page.typeAll")}</DropdownMenuRadioItem>
              {PROJECT_EDITOR_TYPE_VALUES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(projectEditorTypeLabelKey(value))}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 gap-2 px-3 text-sm"
              disabled={disabled}
              aria-label={t("page.sortLabel")}
            >
              <ArrowsDownUp className="h-4 w-4" aria-hidden />
              <span>{t(projectSortLabelKey(sort))}</span>
              <span className="text-muted-foreground">{t(projectSortOrderLabelKey(order))}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuRadioGroup
              value={sort}
              onValueChange={(value) => onSortChange({ sort: value as ProjectSort, order })}
            >
              {PROJECT_SORT_VALUES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(projectSortLabelKey(value))}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={order}
              onValueChange={(value) => onSortChange({ sort, order: value as ProjectSortOrder })}
            >
              {PROJECT_SORT_ORDER_VALUES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(projectSortOrderLabelKey(value))}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant={view === "grid" ? "secondary" : "ghost"}
            size="icon"
            className="h-10 w-10"
            disabled={disabled}
            aria-pressed={view === "grid"}
            aria-label={t("page.viewGrid")}
            onClick={() => onViewChange("grid")}
          >
            <SquaresFour className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant={view === "list" ? "secondary" : "ghost"}
            size="icon"
            className="h-10 w-10"
            disabled={disabled}
            aria-pressed={view === "list"}
            aria-label={t("page.viewList")}
            onClick={() => onViewChange("list")}
          >
            <ListBullets className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        {total !== undefined && (
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {t("page.resultsCount", { count: total })}
          </p>
        )}
      </div>
    </div>
  );
}
