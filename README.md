# simulador-de-rata-y-raton

Simulador de vida en 3D de una rata y un ratón que conviven en un terrario. Se les da de comer, se les acaricia y se vigilan sus necesidades mientras comen, beben, duermen, se asean, exploran y corren en la rueda.

![Render en Blender](blender/render_blender.png)

## Familia

Hay una pareja de ratas (Lola y Bruno) y otra de ratones (Nina y Milo). Si están bien alimentados se cortejan, la gestación dura un día del terrario y nacen de una a cuatro crías sin pelo y con los ojos cerrados. La madre las amamanta en el nido; en unos cuatro días son adultas. El pelaje se hereda con dos genes recesivos (negro y albino) más el tono y la calidez. Caben seis individuos por especie y las crías adultas se pueden dar en adopción. Todo está en `web/familia.js` y `web/main.js`.

## Hormigas bravas

En la bandeja se eligen 1, 10, 50 o 100 y se lanzan tocando el terreno (hasta 200). Su conducta depende de cuántas sean: hasta 10 exploran, comen y casi no molestan; con 30 excavan un hormiguero, guardan la comida robada y con ella reponen bajas; con 70 salen en tropa a por un roedor. Los roedores huyen, se las sacuden y a veces se las comen. Las crías y los refugios se respetan y las picaduras no llegan a matar. Tocando una hormiga la cámara la sigue de cerca. Todo está en `web/hormigas.js`; el modelo, en `blender/hormiga.py`.

## Abrirlo

La página carga modelos y texturas, así que necesita un servidor local (no funciona con doble clic) y conexión para descargar three.js:

```sh
python3 -m http.server 8000 --directory web
```

Después abre <http://localhost:8000>. Requiere WebGL 2.

El botón «Detalle» alterna entre el modo alto (hebras reales y efecto de cámara) y el ligero, que es el de partida en móviles. Si el equipo va justo, la página baja la calidad sola.

## Contenido

- `web/`: el simulador. `main.js` (conducta, necesidades e interfaz), `animal.js` (animación procedural), `pelaje.js` (sombreadores del pelo y la piel), `hebras.js` (pelo hebra a hebra), `ojos.js` (iris, párpados y venas), `camara.js` (oclusión, sombras de contacto y profundidad de campo), `mundo.js` (terrario y alimentos).
- `web/luz/`: HDRI «apartment» de Poly Haven (CC0), tomado de `@pmndrs/assets`.
- `blender/`: `roedores.py` genera los modelos con código; `roedores.blend` es la escena editable.
- `texturas_originales/`: imágenes de Higgsfield a 2K. `web/tex/` contiene las versiones de 1024 px.

## Regenerar los modelos

```sh
pip install bpy numpy scipy scikit-image
python blender/roedores.py web --solo rata
python blender/roedores.py web --solo raton
python blender/hormiga.py web
python blender/roedores.py blender --render   # roedores.blend y render.png
```
