import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useParams, Link, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/button';
import { ImageWithFallback } from '../../components/figma/ImageWithFallback';
import {
  ArrowLeft,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { Product } from '../../types';
import dairiLogo from '../../../imports/dairi-logo.svg';
import { buildDairiLineSheetPages, chunkCatalogProducts, formatDairiPrice, hasDairiImageSource, splitPriceListPages } from './dairiLineSheet';

const layoutSpecs = {
  minimal: { perPage: 4, columns: 2 },
  editorial: { perPage: 9, columns: 3 },
  magazine: { perPage: 6, columns: 2 },
};
const formatSpecs = {
  a4: { width: 210, height: 297, label: 'A4' },
  square: { width: 210, height: 210, label: 'Square' },
  portrait: { width: 148, height: 210, label: 'Portrait' },
};
const publicWebsite = (() => {
  try {
    const value = new URL(import.meta.env.VITE_PUBLIC_SITE_URL ?? '');
    return value.protocol === 'https:' && value.pathname === '/' && !value.search && !value.hash ? value.host.replace(/^www\./i, '') : '';
  } catch { return ''; }
})();

function getCatalogNumber(product: Product, index: number) {
  return product.styleNumber?.trim() || product.variants?.find((variant) => variant.sku.trim())?.sku || `STYLE ${index + 1}`;
}

async function waitForPrintImages(selector: string) {
  const printRoot = document.querySelector(selector);
  if (printRoot) {
    await Promise.all(Array.from(printRoot.querySelectorAll('img')).map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const timeout = window.setTimeout(resolve, 5000);
        const finish = () => { window.clearTimeout(timeout); resolve(); };
        image.addEventListener('load', finish, { once: true });
        image.addEventListener('error', finish, { once: true });
      });
    }));
  }
  await Promise.all([400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 12pt "Inter Display"`)));
  await document.fonts.ready;
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
}

function CatalogCoverPage({
  title,
  image,
  format,
  logo,
  brandName,
  website,
}: {
  title: string;
  image: string;
  format: keyof typeof formatSpecs;
  logo: string;
  brandName: string;
  website: string;
}) {
  return (
    <div className="lookbook-catalog-page lookbook-cover-page bg-[#f8f7f4] text-black" style={{ aspectRatio: `${formatSpecs[format].width} / ${formatSpecs[format].height}` }}>
      <div className="lookbook-cover-masthead">
        <img src={logo || dairiLogo} alt={brandName} className="lookbook-cover-logo" />
        <h2>{title || 'COLLECTION TITLE'}</h2>
      </div>
      <div className="lookbook-cover-image">
        {image ? (
          <ImageWithFallback
            src={image}
            alt={title || 'Lookbook cover'}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="lookbook-cover-placeholder">
            <span>Upload a cover image</span>
          </div>
        )}
        <span className="lookbook-cover-side lookbook-cover-side-left">{brandName.toUpperCase()}</span>
        {website && <span className="lookbook-cover-side lookbook-cover-side-right">{website.toUpperCase()}</span>}
      </div>
    </div>
  );
}

function CatalogPage({
  title,
  pageNumber,
  products,
  startIndex,
  layout,
  format,
  logo,
  brandName,
  email,
  website,
}: {
  title: string;
  pageNumber: number;
  products: Product[];
  startIndex: number;
  layout: keyof typeof layoutSpecs;
  format: keyof typeof formatSpecs;
  logo: string;
  brandName: string;
  email: string;
  website: string;
}) {
  const slots = Array.from({ length: layoutSpecs[layout].perPage }, (_, index) => products[index] || null);

  return (
    <div className="lookbook-catalog-page bg-[#f8f7f4] text-black" style={{ aspectRatio: `${formatSpecs[format].width} / ${formatSpecs[format].height}` }}>
      <header className="lookbook-catalog-header">
        <div className="lookbook-catalog-brand">
          <img src={logo || dairiLogo} alt={brandName} />
          <p>{title || `${brandName} CATALOG`}</p>
        </div>
        <p>Page-{pageNumber}</p>
      </header>

      <main className="lookbook-catalog-grid" style={{ gridTemplateColumns: `repeat(${layoutSpecs[layout].columns}, minmax(0, 1fr))` }}>
        {slots.map((product, index) => (
          <div key={product?.id || `empty-${index}`} className="lookbook-catalog-item">
            {product ? (
              <>
                <div className="lookbook-catalog-image">
                  <ImageWithFallback
                    src={product.images[0]}
                    alt={product.name}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="lookbook-catalog-caption">
                  <p className="lookbook-catalog-number">
                    {getCatalogNumber(product, startIndex + index)}
                  </p>
                  <p className="lookbook-catalog-price">
                    {new Intl.NumberFormat('en-US', {
                      style: 'currency',
                      currency: 'USD',
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }).format(product.price)}
                  </p>
                </div>
              </>
            ) : (
              <div className="lookbook-catalog-empty" />
            )}
          </div>
        ))}
      </main>

      <footer className="lookbook-catalog-footer">
        <div>{website && <p>{website}</p>}</div>
        <div className="text-right">{email && <p>{email}</p>}</div>
      </footer>
    </div>
  );
}

const templateContact = {
  website: 'WWW.DAIRIFASHION.COM',
  address: '850 S BROADWAY | #402 | LOS ANGELES, CA 90014',
  phone: 'PHONE: 1(213) 624-1258',
  fax: 'FAX: 1(213) 624-0087',
};

function DairiFooter() {
  return <footer className="dairi-template-footer"><div><p>{templateContact.website}</p><p>{templateContact.address}</p></div><div className="text-right"><p>{templateContact.phone}</p><p>{templateContact.fax}</p></div></footer>;
}

function DairiProductPage({ title, pageNumber, products, productIndexes }: { title: string; pageNumber: number; products: Product[]; productIndexes: ReadonlyMap<string, number> }) {
  return <div className="dairi-template-page">
    <header className="dairi-template-header"><div className="dairi-template-title">{title}</div><div>PAGE-{pageNumber}</div></header>
    <main className="dairi-template-products">{products.map((product, index) => <article className="dairi-template-product" key={product.id}>
      <div className="dairi-template-product-image"><DairiPrintImage src={product.images[0]} alt={product.name} fit="contain" /></div>
      <p>{getCatalogNumber(product, productIndexes.get(product.id) ?? index)}</p>
    </article>)}</main>
    <DairiFooter />
  </div>;
}

function DairiPrintImage({ src, alt, fit }: { src?: string; alt: string; fit: 'cover' | 'contain' }) {
  const [failed, setFailed] = useState(false);
  const imageSource = src?.trim();
  if (!hasDairiImageSource(imageSource) || failed) {
    return <div className="dairi-image-unavailable" role="img" aria-label={`${alt}: image unavailable`}>Image unavailable</div>;
  }
  return <img src={imageSource} alt={alt} className={`h-full w-full object-${fit}`} onError={() => setFailed(true)} />;
}

function DairiCoverPage({ title, image, logo, brandName }: { title: string; image: string; logo: string; brandName: string }) {
  return <div className="dairi-template-page dairi-template-cover">
    <div className="dairi-cover-brand"><img src={logo || dairiLogo} alt={brandName} /><h1>{title}</h1></div>
    <div className="dairi-cover-image">{image ? <DairiPrintImage src={image} alt={`${title} collection`} fit="cover" /> : <div className="dairi-image-unavailable">{brandName}</div>}<div className="dairi-cover-caption"><span>{brandName}</span><span>{templateContact.website}</span></div></div>
  </div>;
}

function DairiContactPage({ logo, brandName }: { logo: string; brandName: string }) {
  return <div className="dairi-template-page dairi-template-contact"><div className="dairi-contact-logo"><img src={logo || dairiLogo} alt={brandName} /></div><div className="dairi-contact-details"><p>{templateContact.website}</p><p>{templateContact.address}</p><p>{templateContact.phone}</p><p>{templateContact.fax}</p></div></div>;
}

function DairiBackCover({ logo, brandName }: { logo: string; brandName: string }) {
  return <div className="dairi-template-page dairi-template-back-cover"><img src={logo || dairiLogo} alt={brandName} /><div><p>{templateContact.website}</p><p>{templateContact.address}</p><p>{templateContact.phone}</p><p>{templateContact.fax}</p></div></div>;
}

function DairiPricePage({ pageNumber, groups, productIndexes }: { pageNumber: number; groups: ReturnType<typeof splitPriceListPages>[number]; productIndexes: ReadonlyMap<string, number> }) {
  return <div className="dairi-template-page dairi-template-price-page">
    <header className="dairi-template-header"><div className="dairi-template-title">PRICE LIST</div><div>PAGE-{pageNumber}</div></header>
    <main className="dairi-price-grid">{groups.map(group => <section className="dairi-price-group" key={group.pageNumber}>
      <h2>PAGE {group.pageNumber}</h2><div className="dairi-price-columns">{[
        group.products.slice(0, Math.ceil(group.products.length / 2)),
        group.products.slice(Math.ceil(group.products.length / 2)),
      ].map((column, columnIndex) => <table key={columnIndex}><thead><tr><th>ITEM ID</th><th>PRICE</th></tr></thead>
        <tbody>{column.map(product => <tr key={product.id}>
          <td>{getCatalogNumber(product, productIndexes.get(product.id) ?? 0)}</td>
          <td>{formatDairiPrice(product.price)}</td>
        </tr>)}</tbody></table>)}</div>
    </section>)}</main>
    <DairiFooter />
  </div>;
}

export function LookbookPreview() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { lookbooks, products, settings, updateLookbook } = useApp();
  const [currentPage, setCurrentPage] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const autoDownloadStarted = useRef(false);
  const generationInProgress = useRef(false);

  useEffect(() => {
    return () => {
      document.body.classList.remove('dairi-line-sheet-mode');
    };
  }, []);

  const lookbook = lookbooks.find((l) => l.id === id);

  const handleDairiDownload = useCallback(async () => {
    if (!lookbook || generationInProgress.current) return;
    generationInProgress.current = true;
    setIsGenerating(true);
    setIsExporting(true);
    toast.info('Preparing your DAIRI PDF download…');

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      // Let React reveal the print-ready template before waiting for its assets.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
      await waitForPrintImages('.dairi-line-sheet-print-root');
      const pageElements = Array.from(document.querySelectorAll<HTMLElement>(
        '.dairi-line-sheet-print-root.is-exporting .dairi-template-page',
      ));
      if (!pageElements.length) throw new Error('The lookbook pages could not be prepared');

      const expectedPageWidth = (210 / 25.4) * 96;
      const expectedPageHeight = (297 / 25.4) * 96;
      const hasIncorrectPageSize = pageElements.some((page) => {
        const bounds = page.getBoundingClientRect();
        return Math.abs(bounds.width - expectedPageWidth) > 1.5
          || Math.abs(bounds.height - expectedPageHeight) > 1.5;
      });
      if (hasIncorrectPageSize) {
        throw new Error('The PDF pages could not be prepared at the correct A4 size. Please try again.');
      }

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      pdf.setProperties({ title: lookbook.name, subject: 'DAIRI lookbook' });
      for (const [index, page] of pageElements.entries()) {
        const canvas = await html2canvas(page, {
          scale: 2,
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#fbfaf8',
          logging: false,
          imageTimeout: 15000,
        });
        if (index > 0) pdf.addPage('a4', 'portrait');
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
        canvas.width = 0;
        canvas.height = 0;
      }

      const safeName = lookbook.name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'lookbook';
      pdf.save(`${safeName}-DAIRI.pdf`);
      toast.success('Your DAIRI PDF has been downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate the PDF. Please try again.');
    } finally {
      generationInProgress.current = false;
      setIsExporting(false);
      setIsGenerating(false);
    }
  }, [lookbook]);

  const shouldAutoDownload = searchParams.get('download') === '1';
  useEffect(() => {
    if (!lookbook || !shouldAutoDownload || autoDownloadStarted.current) return;
    autoDownloadStarted.current = true;
    void handleDairiDownload();
  }, [lookbook, shouldAutoDownload, handleDairiDownload]);

  if (!lookbook) {
    return (
      <div className="admin-page p-8 lg:p-10">
        <div className="max-w-7xl mx-auto text-center py-16">
          <p className="text-neutral-600">Lookbook not found</p>
          <Link to="/admin/lookbooks" className="text-sm underline mt-4 inline-block">
            Back to lookbooks
          </Link>
        </div>
      </div>
    );
  }

  const lookbookProducts = lookbook.productIds
    .map((pid) => products.find((p) => p.id === pid))
    .filter(Boolean) as Product[];
  const productIndexes = new Map(lookbookProducts.map((product, index) => [product.id, index]));

  const layoutSpec = layoutSpecs[lookbook.layout];
  const formatSpec = formatSpecs[lookbook.format];
  const productPages = chunkCatalogProducts(lookbookProducts, layoutSpec.perPage);
  const dairiProductPages = buildDairiLineSheetPages(lookbookProducts, lookbook.sections);
  const dairiPricePages = splitPriceListPages(dairiProductPages);
  const dairiPreviewPages = dairiProductPages.length + dairiPricePages.length + 3;
  const previewPageCount = dairiPreviewPages;

  const handleRegenerate = async () => {
    try {
      const productIds = lookbook.productIds.filter(id => products.some(product => product.id === id));
      const productIdSet = new Set(productIds);
      await updateLookbook(lookbook.id, {
        layout: settings.defaultLayout,
        format: settings.defaultFormat,
        productIds,
        sections: lookbook.sections?.map(section => ({ ...section, productIds: section.productIds.filter(id => productIdSet.has(id)) })).filter(section => section.productIds.length),
      });
      setCurrentPage(0);
      toast.success('Lookbook refreshed with current defaults');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not refresh lookbook');
    }
  };

  return (
    <div className="admin-page p-8 lg:p-10">
      <div className="max-w-5xl mx-auto">
        <Link
          to="/admin/lookbooks"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-black mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to lookbooks
        </Link>

        <div className="flex items-center justify-between mb-8">
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[3px] text-black/40">
              Catalog PDF
            </p>
            <h1 className="text-4xl mb-2 font-medium tracking-tight">{lookbook.name}</h1>
            <p className="text-neutral-600">{lookbookProducts.length} products · DAIRI A4 template · 3 × 3 styles · prices in a separate appendix</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={handleRegenerate}
              variant="outline"
              className="admin-button border-neutral-300 rounded-none h-12 px-6"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Regenerate
            </Button>
            <Button
              onClick={handleDairiDownload}
              disabled={isGenerating}
              className="admin-button bg-black text-white hover:bg-neutral-800 rounded-none h-12 px-6"
            >
              <Download className="w-4 h-4 mr-2" />
              {isGenerating ? 'Preparing...' : 'Download PDF'}
            </Button>
          </div>
        </div>

        <div className="bg-neutral-100 p-6 lg:p-12 flex flex-col items-center">
          <div className="w-full max-w-[620px] shadow-2xl">
            {currentPage === 0 ? <DairiCoverPage title={lookbook.coverTitle || lookbook.name} image={lookbook.coverImage || ''} logo={settings.logo} brandName={settings.brandName} />
              : currentPage === 1 ? <DairiContactPage logo={settings.logo} brandName={settings.brandName} />
                : currentPage < dairiProductPages.length + 2 ? <DairiProductPage title={dairiProductPages[currentPage - 2]?.title || lookbook.name} pageNumber={currentPage - 1} products={dairiProductPages[currentPage - 2]?.products || []} productIndexes={productIndexes} />
                  : currentPage < dairiProductPages.length + dairiPricePages.length + 2 ? <DairiPricePage pageNumber={currentPage + 1} groups={dairiPricePages[currentPage - dairiProductPages.length - 2] || []} productIndexes={productIndexes} />
                    : <DairiBackCover logo={settings.logo} brandName={settings.brandName} />}
          </div>

          <div className="flex items-center gap-6 mt-8">
            <button
              onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
              disabled={currentPage === 0}
              className="p-2 hover:bg-neutral-200 disabled:opacity-30 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm text-neutral-600">
              Page {currentPage + 1} of {previewPageCount}
            </span>
            <button
              onClick={() => setCurrentPage(Math.min(previewPageCount - 1, currentPage + 1))}
              disabled={currentPage >= previewPageCount - 1}
              className="p-2 hover:bg-neutral-200 disabled:opacity-30 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="admin-panel mt-8 p-6">
          <h2 className="text-lg mb-4 tracking-tight">Export Settings</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-neutral-600 uppercase tracking-wider text-xs mb-1">Format</p>
              <p>A4 · 210 × 297 mm</p>
            </div>
            <div>
              <p className="text-neutral-600 uppercase tracking-wider text-xs mb-1">Layout</p>
              <p>3 columns × 3 rows</p>
            </div>
            <div>
              <p className="text-neutral-600 uppercase tracking-wider text-xs mb-1">Products</p>
              <p>{lookbookProducts.length} styles across {dairiProductPages.length} pages and {dairiPricePages.length} price page{dairiPricePages.length === 1 ? '' : 's'}</p>
            </div>
          </div>
        </div>
      </div>

      <style>{`@media print { @page { margin: 0; size: ${formatSpec.width}mm ${formatSpec.height}mm; } .lookbook-print-root { width: ${formatSpec.width}mm !important; } .lookbook-print-root .lookbook-catalog-page { height: ${formatSpec.height}mm !important; width: ${formatSpec.width}mm !important; } }`}</style>
      <div className="lookbook-print-root" aria-hidden="true">
        <CatalogCoverPage
          title={lookbook.coverTitle || lookbook.name}
          image={lookbook.coverImage || ''}
          format={lookbook.format}
          logo={settings.logo}
          brandName={settings.brandName}
          website={publicWebsite}
        />
        {productPages.map((pageProducts, pageIndex) => (
          <CatalogPage
            key={pageIndex}
            title={lookbook.coverTitle || lookbook.name}
            pageNumber={pageIndex + 1}
            products={pageProducts}
            startIndex={pageIndex * layoutSpec.perPage}
            layout={lookbook.layout}
            format={lookbook.format}
            logo={settings.logo}
            brandName={settings.brandName}
            email={settings.email}
            website={publicWebsite}
          />
        ))}
      </div>
      <div className={`dairi-line-sheet-print-root${isExporting ? ' is-exporting' : ''}`} aria-hidden="true">
        <DairiCoverPage title={lookbook.coverTitle || lookbook.name} image={lookbook.coverImage || ''} logo={settings.logo} brandName={settings.brandName} />
        <DairiContactPage logo={settings.logo} brandName={settings.brandName} />
        {dairiProductPages.map((page, index) => <DairiProductPage key={index} title={page.title || lookbook.name} pageNumber={index + 1} products={page.products} productIndexes={productIndexes} />)}
        {dairiPricePages.map((groups, index) => <DairiPricePage key={index} pageNumber={dairiProductPages.length + index + 3} groups={groups} productIndexes={productIndexes} />)}
        <DairiBackCover logo={settings.logo} brandName={settings.brandName} />
      </div>
    </div>
  );
}
