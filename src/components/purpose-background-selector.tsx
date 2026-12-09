'use client';

import React from 'react';
import Image from 'next/image';
import { Check, Filter, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormDescription, FormLabel } from '@/components/ui/form';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PurposePlaceholder } from '@/components/purpose-placeholder';
import type { GalleryImageOption } from '@/lib/default-images';
import { normalizePurposeFolderName } from '@/lib/storage-path';
import { cn, getImageSrc } from '@/lib/utils';

interface PurposeBackgroundSelectorProps {
  title: string;
  purpose?: string | null;
  category?: string | null;
  imagePreview: string | null;
  selectedDefaultImageUrl: string | null;
  galleryOptions: GalleryImageOption[];
  showAllPurposes: boolean;
  onToggleShowAllPurposes: () => void;
  onImageFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: () => void;
  onSelectGalleryUrl: (url: string) => void;
  hasUploadedFile?: boolean;
  inputId?: string;
  showCustomImage?: boolean;
  onShowCustomImageChange?: (val: boolean) => void;
  recommendedSizeText?: string;
}

/**
 * Shared header background picker & custom Purpose-folder uploader for Campaigns and Appeals.
 * Filters available registry & shared Storage gallery images by selected Purpose/Category.
 */
export function PurposeBackgroundSelector({
  title,
  purpose,
  category,
  imagePreview,
  selectedDefaultImageUrl,
  galleryOptions,
  showAllPurposes,
  onToggleShowAllPurposes,
  onImageFileChange,
  onRemoveImage,
  onSelectGalleryUrl,
  hasUploadedFile = false,
  inputId = 'imageFile',
  showCustomImage = true,
  onShowCustomImageChange,
  recommendedSizeText = 'PNG, JPG, WEBP Recommended',
}: PurposeBackgroundSelectorProps) {
  const purposeFolder = normalizePurposeFolderName(purpose || category || 'General');
  const displayUrl = imagePreview || (selectedDefaultImageUrl ? getImageSrc(selectedDefaultImageUrl) : null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FormLabel className="font-bold text-primary">{title}</FormLabel>
        <div className="flex items-center gap-3">
          {typeof onShowCustomImageChange === 'function' && (
            <div className="flex items-center gap-2">
              <Label htmlFor={`${inputId}-show-custom`} className="text-[10px] font-bold text-muted-foreground">
                Show Custom Image
              </Label>
              <Switch
                id={`${inputId}-show-custom`}
                checked={showCustomImage}
                onCheckedChange={onShowCustomImageChange}
                className="scale-75"
              />
            </div>
          )}
          <label
            htmlFor={inputId}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary text-xs font-bold cursor-pointer transition-colors touch-manipulation"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            Upload to {purposeFolder} Folder
          </label>
        </div>
      </div>

      <label
        htmlFor={inputId}
        className="relative flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-primary/20 rounded-xl cursor-pointer bg-card hover:bg-secondary transition-all overflow-hidden group"
      >
        <input
          type="file"
          id={inputId}
          className="hidden"
          accept="image/png, image/jpeg, image/webp"
          onChange={onImageFileChange}
        />
        {displayUrl && showCustomImage ? (
          <>
            <Image
              src={displayUrl.startsWith('data:') ? displayUrl : getImageSrc(displayUrl)}
              alt="Background Preview"
              fill
              sizes="100vw"
              className="object-cover rounded-xl transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent group-hover:from-black/65 transition-colors" />
            {hasUploadedFile || imagePreview ? (
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2 h-7 w-7 shadow-lg z-20"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveImage();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : (
              <div className="absolute top-2 right-2 px-3 py-1 bg-primary text-white text-[9px] font-black uppercase tracking-widest rounded-full shadow-lg z-10 flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> {purposeFolder} Match
              </div>
            )}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold shadow-lg whitespace-nowrap pointer-events-none">
              <UploadCloud className="h-3.5 w-3.5" />
              Click To Upload New {purposeFolder} Image
            </div>
          </>
        ) : !showCustomImage ? (
          <div className="w-full h-full relative group">
            <PurposePlaceholder purpose={purpose || undefined} category={category || undefined} className="rounded-lg" />
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/95 text-primary shadow-md text-xs font-bold">
                <UploadCloud className="w-4 h-4" />
                Click To Upload {purposeFolder} Image
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            <UploadCloud className="w-8 h-8 mb-2 text-muted-foreground" />
            <p className="mb-2 text-sm text-center text-muted-foreground font-normal">
              <span className="font-bold text-primary">Click To Upload</span> Or Drag And Drop
            </p>
            <p className="text-[10px] text-muted-foreground font-normal tracking-tighter">{recommendedSizeText}</p>
          </div>
        )}
      </label>

      <FormDescription className="text-[11px] font-normal opacity-75">
        New uploads are saved once inside the shared <strong>{purposeFolder}</strong> folder and linked without duplicating files.
      </FormDescription>

      {/* Purpose-Filtered Gallery */}
      <div className="pt-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="text-[10px] font-black uppercase tracking-widest text-primary/60 flex items-center gap-1.5">
            <Filter className="h-3 w-3" />
            {showAllPurposes
              ? `All Registry Backgrounds (${galleryOptions.length})`
              : `${purposeFolder} Gallery Backgrounds (${galleryOptions.length})`}
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggleShowAllPurposes}
            className="h-7 px-2.5 text-[10px] font-bold text-primary hover:bg-primary/5 rounded-lg"
          >
            {showAllPurposes ? `Filter: ${purposeFolder} Only` : 'Show All Purposes'}
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-56 overflow-y-auto pr-1">
          {galleryOptions.map((asset) => {
            const isSelected = selectedDefaultImageUrl === asset.url && !hasUploadedFile;
            return (
              <button
                key={asset.url}
                type="button"
                title={asset.label}
                onClick={() => onSelectGalleryUrl(asset.url)}
                className={cn(
                  'relative w-full aspect-[3/2] rounded-lg overflow-hidden border-2 transition-all bg-secondary/40 group/thumb',
                  isSelected
                    ? 'border-primary ring-2 ring-primary/20 scale-[0.97]'
                    : 'border-transparent opacity-80 hover:opacity-100'
                )}
              >
                <Image src={getImageSrc(asset.url)} alt={asset.label} fill sizes="140px" className="object-cover" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-1.5 py-1 text-left">
                  <p className="text-[9px] font-bold text-white truncate leading-tight">{asset.label}</p>
                </div>
                {isSelected && (
                  <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                    <div className="h-6 w-6 rounded-full bg-primary text-white flex items-center justify-center shadow">
                      <Check className="h-4 w-4" />
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
