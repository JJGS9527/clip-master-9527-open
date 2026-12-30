// Project-only definitions should never replace a global preset. They live with
// the asset, including undo snapshots. The id index itself retains no drawings.
export class ProjectIndex<T extends object> {
  private readonly definitions = new WeakMap<object,T>()
  private readonly byId = new Map<string, WeakRef<T>>()
  get(id:string) { return this.byId.get(id)?.deref() }
  attach(owner:object,id:string,build:()=>T) {
    const cached=this.definitions.get(owner)
    const def=cached??build()
    if(!cached)this.definitions.set(owner,def)
    if(this.byId.size>=512&&this.byId.size%64===0){
      for(const [key,ref] of this.byId)if(!ref.deref())this.byId.delete(key)
    }
    this.byId.set(id,new WeakRef(def))
    return def
  }
}
