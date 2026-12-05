import { useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useParams, Link, useNavigate } from 'react-router';
import { Button } from '../../components/ui/button';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, ChevronDown, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { ImageWithFallback } from '../../components/figma/ImageWithFallback';
import { toast } from 'sonner';
import { ProductForm } from '../products/ProductForm';
import type { Product } from '../../types';

export function CollectionDetail() {
  const { id } = useParams();
  const { collections, products, subcollections, addSubcollection, updateSubcollection, deleteSubcollection, deleteCollection, saveProductOrder } = useApp();
  const navigate = useNavigate();
  const [subcollectionName, setSubcollectionName] = useState('');
  const [savingSubcollection, setSavingSubcollection] = useState(false);
  const [showProductFlow, setShowProductFlow] = useState(false);
  const [initialProductSubcollectionId, setInitialProductSubcollectionId] = useState('');
  const [collapsedSubcollections, setCollapsedSubcollections] = useState<string[]>([]);
  const [draggedSubcollectionId, setDraggedSubcollectionId] = useState('');
  const [draggedProductId, setDraggedProductId] = useState('');
  const [savingSubcollectionOrder, setSavingSubcollectionOrder] = useState(false);
  const [savingProductOrder, setSavingProductOrder] = useState(false);

  const collection = collections.find(c => c.id === id);
  const collectionProducts = products.filter(p => p.collectionId === collection?.id || (!p.collectionId && p.collection === collection?.name)).sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name));
  const collectionSubcollections = subcollections.filter(item => item.collectionId === collection?.id).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const handleDelete = async () => {
    try {
      await deleteCollection(collection.id);
      navigate('/admin/collections');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete collection');
    }
  };

  const handleAddSubcollection = async (event: FormEvent) => {
    event.preventDefault();
    const name = subcollectionName.trim();
    if (!name || !collection) return;
    setSavingSubcollection(true);
    try {
      await addSubcollection({ id: `subcollection-${crypto.randomUUID()}`, collectionId: collection.id, name, sortOrder: collectionSubcollections.length });
      setSubcollectionName('');
      toast.success('Subcollection created');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create subcollection');
    } finally { setSavingSubcollection(false); }
  };

  const handleDeleteSubcollection = async (subcollectionId: string, name: string) => {
    if (!window.confirm(`Remove “${name}”? Its products will stay in this collection without a subcollection.`)) return;
    try { await deleteSubcollection(subcollectionId); toast.success('Subcollection removed'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not remove subcollection'); }
  };

  const openProductFlow = (subcollectionId = '') => {
    setInitialProductSubcollectionId(subcollectionId);
    setShowProductFlow(true);
  };

  const reorderSubcollections = async (fromIndex: number, toIndex: number) => {
    if (savingSubcollectionOrder || fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || toIndex >= collectionSubcollections.length) return;
    const next = [...collectionSubcollections];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setSavingSubcollectionOrder(true);
    try {
      await Promise.all(next.map((item, index) => updateSubcollection(item.id, { sortOrder: index })));
      toast.success('Subcollection order saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save subcollection order');
    } finally { setSavingSubcollectionOrder(false); setDraggedSubcollectionId(''); }
  };

  const reorderProducts = async (items: Product[], fromIndex: number, toIndex: number) => {
    if (savingProductOrder || fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || toIndex >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setSavingProductOrder(true);
    try {
      await saveProductOrder(next.map((product, index) => ({ id: product.id, sortOrder: index })));
      toast.success('Product order saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save product order');
    } finally { setSavingProductOrder(false); setDraggedProductId(''); }
  };

  const renderProductGrid = (items: Product[]) => <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4">
    {items.map((product, index) => <article
      key={product.id}
      className={`group relative cursor-pointer ${draggedProductId === product.id ? 'opacity-50' : ''}`}
      onClick={() => navigate(`/admin/products/${product.id}/edit`)}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        const fromIndex = items.findIndex(item => item.id === draggedProductId);
        void reorderProducts(items, fromIndex, index);
      }}
    >
      <div className="relative mb-3 aspect-[3/4] overflow-hidden bg-neutral-100">
        <ImageWithFallback src={product.images[0]} alt={product.name} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        <div className="absolute left-2 top-2 flex items-center gap-1 bg-white/95 p-1 shadow-sm" onClick={event => event.stopPropagation()}>
          <button type="button" draggable={!savingProductOrder} onDragStart={event => { event.stopPropagation(); setDraggedProductId(product.id); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDraggedProductId('')} aria-label={`Drag ${product.name} to reorder`} title="Drag to reorder" className="cursor-grab px-1 text-neutral-500 active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
          <button type="button" disabled={savingProductOrder || index === 0} onClick={event => { event.stopPropagation(); void reorderProducts(items, index, index - 1); }} aria-label={`Move ${product.name} up`} className="p-1 text-neutral-700 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
          <button type="button" disabled={savingProductOrder || index === items.length - 1} onClick={event => { event.stopPropagation(); void reorderProducts(items, index, index + 1); }} aria-label={`Move ${product.name} down`} className="p-1 text-neutral-700 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
        </div>
      </div>
      <h3 className="mb-1 truncate text-sm">{product.name}</h3>
      <p className="text-sm text-neutral-600">${product.price}</p>
    </article>)}
    {items.length === 0 && <p className="border border-dashed border-neutral-300 p-6 text-sm text-neutral-500">No products here yet.</p>}
  </div>;

  if (!collection) {
    return (
      <div className="admin-page p-8 lg:p-10">
        <div className="max-w-7xl mx-auto text-center">
          <p className="text-neutral-600">Collection not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <Link
          to="/admin/collections"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-black mb-5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to collections
        </Link>

        <div className="mb-8 flex flex-col gap-5 border-b border-neutral-200 pb-7 sm:flex-row sm:items-center">
          <div className="h-36 w-32 shrink-0 overflow-hidden bg-neutral-100 sm:h-40 sm:w-36">
              <ImageWithFallback
                src={collection.image}
                alt={collection.name}
                className="w-full h-full object-cover"
              />
          </div>

          <div className="min-w-0 flex-1">
            <div className="inline-block px-3 py-1 bg-neutral-100 text-xs uppercase tracking-wider mb-2">
              {collection.season}
            </div>
            <h1 className="text-3xl sm:text-4xl mb-2 tracking-tight">{collection.name}</h1>
            <p className="text-sm text-neutral-600 mb-3 max-w-3xl">
              {collection.description}
            </p>
            <p className="mb-4 text-xs text-neutral-500">{collectionProducts.length} products · {collectionSubcollections.length} subcollections</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => navigate(`/admin/lookbooks?collection=${encodeURIComponent(collection.id)}`)}
                className="bg-black text-white hover:bg-neutral-800 rounded-none h-10 px-4"
              >
                <BookOpen className="w-4 h-4 mr-2" />
                Preview lookbook
              </Button>
              <Button variant="outline" onClick={() => navigate(`/admin/collections/${collection.id}/edit`)} className="rounded-none h-10 px-4"><Pencil className="w-4 h-4 mr-2" />Edit collection</Button>
              <Button variant="outline" onClick={() => { if (window.confirm(`Delete ${collection.name}? Products will remain in the catalog without a collection.`)) void handleDelete(); }} className="rounded-none h-10 px-4 text-red-700"><Trash2 className="w-4 h-4 mr-2" />Delete</Button>
            </div>
          </div>
        </div>

        <section className="mb-8 rounded-sm border border-neutral-200 bg-white p-4 sm:p-5">
          <div className="mb-3"><h2 className="text-lg tracking-tight">Subcollections</h2><p className="mt-1 text-xs text-neutral-600">Subcollection names appear as headings in the lookbook. Create one before adding products.</p></div>
          <form onSubmit={handleAddSubcollection} className="flex max-w-xl gap-3">
            <input aria-label="New subcollection name" value={subcollectionName} onChange={event => setSubcollectionName(event.target.value)} maxLength={120} required placeholder="e.g. Knitwear" className="h-11 min-w-0 flex-1 border border-neutral-300 bg-white px-3 text-sm" />
            <Button type="submit" disabled={savingSubcollection} className="admin-button h-11 rounded-none bg-black px-4 text-white">{savingSubcollection ? 'Adding…' : 'Create'}</Button>
          </form>
          {collectionSubcollections.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{collectionSubcollections.map(item => <span key={item.id} className="inline-flex items-center gap-2 border border-neutral-200 px-3 py-2 text-sm">{item.name}<button type="button" aria-label={`Remove ${item.name}`} onClick={() => void handleDeleteSubcollection(item.id, item.name)} className="text-neutral-400 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button></span>)}</div>}
        </section>

        {showProductFlow && <section className="mb-12 border border-neutral-200 bg-white p-5 sm:p-8" aria-label="Add product to collection">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-[10px] uppercase tracking-[3px] text-black/40">Add to {collection.name}</p><h2 className="mt-2 text-2xl tracking-tight">Create a product</h2><p className="mt-2 text-sm text-neutral-600">The collection is preselected. Choose a subcollection, then complete the product steps without leaving this page.</p></div>
            <Button type="button" variant="outline" onClick={() => setShowProductFlow(false)} className="h-10 rounded-none px-4">Close</Button>
          </div>
          <ProductForm
            embedded
            initialCollectionId={collection.id}
            initialSubcollectionId={initialProductSubcollectionId}
            onCancel={() => setShowProductFlow(false)}
            onSaved={() => { setShowProductFlow(false); setInitialProductSubcollectionId(''); }}
          />
        </section>}

        <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl tracking-tight">Products by subcollection</h2><p className="mt-1 text-xs text-neutral-500">Drag items or use the arrows to set their lookbook order.</p></div>
            {collectionSubcollections.length > 0 && <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setCollapsedSubcollections([])} className="h-9 rounded-none px-3">Show all</Button><Button type="button" variant="outline" onClick={() => setCollapsedSubcollections(collectionSubcollections.map(item => item.id))} className="h-9 rounded-none px-3">Collapse all</Button></div>}
          </div>
          {collectionSubcollections.map((subcollection, subcollectionIndex) => {
            const items = collectionProducts.filter(product => product.subcollectionId === subcollection.id);
            const collapsed = collapsedSubcollections.includes(subcollection.id);
            return <section
              key={subcollection.id}
              className={`mb-5 border border-neutral-200 bg-white ${draggedSubcollectionId === subcollection.id ? 'opacity-60' : ''}`}
              onDragOver={event => { if (draggedSubcollectionId) event.preventDefault(); }}
              onDrop={event => {
                event.preventDefault();
                const fromIndex = collectionSubcollections.findIndex(item => item.id === draggedSubcollectionId);
                void reorderSubcollections(fromIndex, subcollectionIndex);
              }}
            >
              <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4">
                <button type="button" onClick={() => setCollapsedSubcollections(current => collapsed ? current.filter(id => id !== subcollection.id) : [...current, subcollection.id])} aria-expanded={!collapsed} aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${subcollection.name}`} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${collapsed ? '-rotate-90' : ''}`} />
                  <span className="truncate text-lg font-medium">{subcollection.name}</span>
                  <span className="shrink-0 text-xs text-neutral-500">{items.length} products</span>
                </button>
                <div className="flex items-center gap-1">
                  <button type="button" draggable={!savingSubcollectionOrder} onDragStart={event => { setDraggedSubcollectionId(subcollection.id); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDraggedSubcollectionId('')} aria-label={`Drag ${subcollection.name} to reorder`} title="Drag to reorder" className="cursor-grab p-2 text-neutral-500 active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
                  <button type="button" disabled={savingSubcollectionOrder || subcollectionIndex === 0} onClick={() => void reorderSubcollections(subcollectionIndex, subcollectionIndex - 1)} aria-label={`Move ${subcollection.name} up`} className="p-2 text-neutral-700 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" disabled={savingSubcollectionOrder || subcollectionIndex === collectionSubcollections.length - 1} onClick={() => void reorderSubcollections(subcollectionIndex, subcollectionIndex + 1)} aria-label={`Move ${subcollection.name} down`} className="p-2 text-neutral-700 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                  <Button onClick={() => openProductFlow(subcollection.id)} className="h-10 rounded-none bg-black px-4 text-white hover:bg-neutral-800"><Plus className="mr-2 h-4 w-4" />Add product</Button>
                </div>
              </div>
              {!collapsed && <div className="border-t border-neutral-200 p-3 sm:p-4">{renderProductGrid(items)}</div>}
            </section>;
          })}
          {collectionProducts.some(product => !product.subcollectionId || !collectionSubcollections.some(item => item.id === product.subcollectionId)) && <section className="mb-5 border border-neutral-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4"><div><h3 className="text-lg font-medium">Unassigned products</h3><p className="text-xs text-neutral-500">Products without a subcollection</p></div><Button onClick={() => openProductFlow()} className="h-10 rounded-none bg-black px-4 text-white hover:bg-neutral-800"><Plus className="mr-2 h-4 w-4" />Add product</Button></div><div className="border-t border-neutral-200 p-3 sm:p-4">{renderProductGrid(collectionProducts.filter(product => !product.subcollectionId || !collectionSubcollections.some(item => item.id === product.subcollectionId)))}</div></section>}
          {collectionProducts.length === 0 && <p className="border border-dashed border-neutral-300 p-8 text-sm text-neutral-600">No products yet. Create a subcollection above, then add products from its section to keep the lookbook organized.</p>}
        </div>
      </div>
    </div>
  );
}
