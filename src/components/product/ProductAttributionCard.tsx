import React from 'react';
import { ExternalLink, Scale } from 'lucide-react';
import type { ProductAttribution } from '../../types';

interface ProductAttributionCardProps {
  attribution?: ProductAttribution;
  productName?: string;
}

export const ProductAttributionCard: React.FC<ProductAttributionCardProps> = ({
  attribution,
  productName,
}) => {
  if (!attribution) return null;

  const displayLicense = attribution.canonicalLicenseName ?? attribution.licenseType;
  const designTitle = attribution.designTitle ?? productName ?? 'Original 3D Design';

  return (
    <div className="mt-4 p-4 rounded-xl bg-white border border-[#E6E2D8] text-xs text-zinc-600 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#111111]">
          <Scale className="w-3.5 h-3.5 text-[#9E7722]" />
          {attribution.attributionRequired
            ? 'Design Attribution & Licence'
            : 'Design Provenance (CC0 / Public Domain)'}
        </span>

        {attribution.licenseDeedUrl ? (
          <a
            href={attribution.licenseDeedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#9E7722] hover:underline"
          >
            {displayLicense}
            <ExternalLink className="w-3 h-3" />
          </a>
        ) : (
          <span className="font-semibold text-[#111111]">
            Licence: {displayLicense}
          </span>
        )}
      </div>

      <div className="space-y-1 leading-relaxed">
        <p>
          Original Design:{' '}
          <a
            href={attribution.makerworldUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#111111] hover:text-[#9E7722] underline-offset-2 hover:underline inline-flex items-center gap-1"
          >
            {designTitle}
            <ExternalLink className="w-3 h-3" />
          </a>
        </p>

        <p>
          Creator:{' '}
          {attribution.creatorUrl ? (
            <a
              href={attribution.creatorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#111111] hover:text-[#9E7722] underline-offset-2 hover:underline inline-flex items-center gap-1"
            >
              {attribution.creatorName}
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <strong className="text-[#111111]">{attribution.creatorName}</strong>
          )}
        </p>

        <p className="text-zinc-500">
          Physical 3D-printed product manufactured on demand by Print Zilla Studio from the
          original digital model.{' '}
          {attribution.modificationsMade
            ? attribution.modificationsNote || 'Physical adaptation applied.'
            : 'No structural modifications made to the geometry.'}
        </p>

        {!attribution.attributionRequired && (
          <p className="text-zinc-500 italic">
            Shared under public-domain terms ({displayLicense}); attribution is shown as a courtesy and is not legally mandatory.
          </p>
        )}
      </div>
    </div>
  );
};
