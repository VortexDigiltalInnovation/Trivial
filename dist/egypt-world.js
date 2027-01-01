/* Mondo Egitto: ambientazione archeologica 3D con modelli GLB forniti. */
(() => {
  const cache = new Map();
  function build({ THREE, spaces, TOP, PAINT, mat }) {
    const group = new THREE.Group();
    const anim = [];
    const loader = THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
    const stone = mat('#c8a66b', { roughness: .92 });
    const dark = mat('#73502d', { roughness: .9 });
    const gold = mat('#d7a52f', { metalness: .72, roughness: .3, emissive: 0x4b2b08, emissiveIntensity: .12 });
    const blue = mat('#087f9b', { metalness: .3, roughness: .3 });
    const disk = (ri, ro, material, y) => {
      const o = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 128), material);
      o.rotation.x = -Math.PI/2; o.position.y = y; group.add(o); return o;
    };
    // piattaforma di arenaria e anelli decorativi
    const base = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, .42, 128), dark);
    base.position.y = TOP - .34; base.receiveShadow = true; base.castShadow = true; group.add(base);
    disk(5.55, 7.35, stone, TOP - .115);
    disk(5.48, 5.57, gold, TOP - .105);
    disk(3.55, 5.42, mat('#b58d50', { roughness: .95 }), TOP - .09);
    disk(3.48, 3.56, gold, TOP - .075);
    // mosaico centrale blu
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.85, 96), blue);
    pool.rotation.x = -Math.PI/2; pool.position.y = TOP - .055; group.add(pool);
    // anello di geroglifici semplificati incisi, alternati a rosette
    for (let i=0;i<96;i++) {
      const a=i/96*Math.PI*2, r=6.45;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(.045,.018,.22), i%3===0?gold:dark);
      pillar.position.set(Math.cos(a)*r, TOP-.085, Math.sin(a)*r);
      pillar.rotation.y=-a; group.add(pillar);
    }
    // obelisco centrale
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(.13,.25,2.25,4), stone);
    ob.position.set(0, TOP+1.05, 0); ob.rotation.y=Math.PI/4; group.add(ob);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.19,.42,4), gold);
    tip.position.set(0, TOP+2.38, 0); tip.rotation.y=Math.PI/4; group.add(tip);
    // colonne e bracieri intorno alla scena
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, x=Math.cos(a)*6.0, z=Math.sin(a)*6.0;
      const col=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,1.35,12), stone);
      col.position.set(x,TOP+.62,z); group.add(col);
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(.32,.22,.16,12),gold);
      cap.position.set(x,TOP+1.36,z); group.add(cap);
      const flame=new THREE.Mesh(new THREE.OctahedronGeometry(.16,1),mat('#ff9c32',{emissive:0xff6a00,emissiveIntensity:1.6}));
      flame.position.set(x,TOP+1.62,z); group.add(flame);
      anim.push(t=>{flame.scale.set(1,1+Math.sin(t*5+i)*.18,1);});
    }
    // loto decorativi galleggianti
    for(let i=0;i<10;i++){
      const a=i*2.399, r=1.5+(i%3)*.35;
      const petal=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),i%2?gold:mat('#f2b8a4'));
      petal.scale.set(.65,.22,1.8); petal.position.set(Math.cos(a)*r,TOP+.02,Math.sin(a)*r); petal.rotation.y=-a; group.add(petal);
    }
    // Carica i modelli reali allegati; normalizzazione robusta per modelli di scale diverse.
    const models=[
      ['tempio-di-karnak.glb', [0,0,-6.2], 4.0, 0],
      ['statua-della-grande-sfinge.glb', [-5.5,0,1.0], 2.3, Math.PI/2],
      ['piramide-egizia-in-pietra.glb', [5.4,0,1.0], 2.8, -Math.PI/2],
      ['camera-funeraria-egizia.glb', [-5.1,0,-4.2], 1.65, .6],
      ['sarcofago-egizio.glb', [5.0,0,-4.1], 1.35, -.6],
    ];
    if(loader) models.forEach(([file,pos,size,rot])=>{
      loader.load('img/egypt/'+file, gltf=>{
        const model=gltf.scene;
        model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();}});
        const box=new THREE.Box3().setFromObject(model), dim=box.getSize(new THREE.Vector3());
        const max=Math.max(dim.x,dim.y,dim.z)||1;
        model.scale.setScalar(size/max);
        const b2=new THREE.Box3().setFromObject(model);
        model.position.set(pos[0], TOP-b2.min.y, pos[2]); model.rotation.y=rot;
        group.add(model);
      }, undefined, err=>console.warn('Modello egizio non caricato:',file,err));
    });
    const sky = new THREE.Color('#d9a85d');
    return { group, background: sky, tick(t){anim.forEach(fn=>fn(t));} };
  }
  window.EgyptWorld={build};
})();
