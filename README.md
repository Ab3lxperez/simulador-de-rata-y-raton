# simulador-de-rata-y-raton

Simulador de vida en 3D de una rata y un ratón que conviven en un terrario. Se les da de comer, se les acaricia y se vigilan sus necesidades mientras comen, beben, duermen, se asean, exploran y corren en la rueda.

![Render en Blender](blender/render_blender.png)

## Terrario

Mide 33,6 × 22,4 unidades (una unidad son unos 11 cm). El tamaño es `HALF`, las piedras `PIEDRAS` y el sitio de cada cosa `SITIO`, en `web/mundo.js`; al cambiarlo hay que ajustar también los topes de posición de `main.js`, `hormigas.js`, `escolopendra.js` y `restos.js`.

## Cámara

Botón izquierdo para girar, ruedita para acercar y **ruedita pulsada para desplazarse**: el punto del suelo agarrado se queda bajo el cursor. En pantallas táctiles, dos dedos. «Ver todo el terrario» vuelve a la vista general.

## Familia

Hay una pareja de ratas (Lola y Bruno) y otra de ratones (Nina y Milo). Si están bien alimentados se cortejan (persecución, olfateo, monta breve y aseo), la gestación dura un día del terrario y nacen de una a cuatro crías sin pelo y con los ojos cerrados. La madre las amamanta en el nido; en unos cuatro días son adultas. El pelaje se hereda con dos genes recesivos (negro y albino) más el tono y la calidez. No hay límite de individuos.

- **Sobrepoblación y peleas.** A partir de catorce por especie sube el agobio: hay más peleas, heridas y menos crías. Llegan forasteros a disputar el sitio.
- **Peso.** Sobrealimentados engordan hasta la obesidad, que los frena y les quita salud; sin comida adelgazan hasta los huesos.
- **Muerte.** Mueren de vejez, hambre, heridas, picaduras o veneno. Los nombres y avisos de los muertos desaparecen de la ficha. Si se extingue una especie se puede añadir una parejita joven, que crece y cría. Todo está en `web/vida.js`.

## Descomposición

`web/restos.js` integra el proceso en horas equivalentes, según tamaño, grasa y temperatura: livideces y rigidez, gas que hincha el vientre, purga de líquido por la boca, rotura (hacia las 23 h), moscas, huevos y larvas, colapso, pérdida del pelo, piel seca y huesos. El líquido es una película fina sobre una rejilla de 60×60 que fluye, se infiltra por capilaridad y se evapora. Es una aproximación, y el tiempo está comprimido: unos seis días del terrario en lugar de semanas.

## Hormigas bravas

Se lanzan de 1 a 500 por toque, sin tope. Su conducta depende de cuántas sean: hasta 10 exploran y casi no molestan; con 30 excavan un hormiguero y almacenan comida; con 70 salen en tropa y pueden matar. Siempre hay una reina entre las lanzadas: pone huevos que pasan a larva, pupa y obrera mientras haya comida. Si muere, la colonia deja de crecer. Está en `web/hormigas.js`; el modelo, en `blender/hormiga.py`.

## Escolopendra gigante

Se suelta de cría (6 cm), joven (17 cm) o adulta (31 cm). Crece mudando la piel, que deja en el suelo, hasta pasar de los 30 cm. Las crías se esconden de día; las medianas y adultas cazan a cualquier hora mientras tengan hambre. Comen bichitos y hormigas de pequeña, crías y ratones después, y ratas de adulta. Se enrolla en la presa, la sujeta con las patas y le inyecta veneno. Los roedores huyen, pero una rata adulta puede plantarle cara y matarla. Está en `web/escolopendra.js`; el modelo, en `blender/escolopendra.py`.

## Hormona de crecimiento

Una jeringuilla con tres dosis: leve (×1,35), fuerte (×1,9) y extra fuerte (×2,7). El animal crece en unos 40 segundos a velocidad 1×, y las crías además maduran. Las dosis se acumulan hasta el máximo que cabe en el terrario. Los gigantes pasan más hambre mientras crecen, envejecen antes y ya no caben en su refugio.

También se puede pinchar a hormigas y escolopendras, que crecen todavía más. Todos los gigantes se vuelven locos, y cuanto mayor es la dosis, peor (`bestias.js`):

- **Ratas y ratones:** cazan a los más pequeños, los sacuden en la boca y los devoran, aunque sean de su especie. Pelean a muerte, se muerden la cola, se golpean contra la pared y sufren convulsiones.
- **Hormigas:** cazan solas, despedazan y se llevan los pedazos. Una reina hormonada pone huevos de los que nacen obreras gigantes.
- **Escolopendras:** no se esconden ni se sacian, matan a cualquiera y se muerden a sí mismas.

Los cadáveres gigantes atraen más moscas y larvas y tardan algo más en deshacerse. Las hormigas gigantes y las escolopendras se secan, crían moho, pierden las patas y quedan en caparazón.

## Inteligencia

La vacuna azul da a cualquier animal, hormiga o escolopendra una inteligencia casi humana en unos 40 segundos (`mentes.js`). Se ve lo que piensan en globos, y además:

- **Ratas y ratones:** conversan, dan clase a los que no están vacunados, escriben en el serrín, construyen una cabaña palo a palo, ordenan una despensa, llevan comida al que pasa hambre, curan heridas y entierran a sus muertos. Ante un peligro dan la alarma y se refugian o contraatacan juntos. Ya no inician peleas, y dominan casi toda la locura de la hormona. Las crías heredan parte.
- **Hormigas:** la lista escribe, y las obreras forman palabras a sus órdenes. También enseña a otra, antena con antena, y esa a la siguiente (`colmena.js`). Con doce listas comprenden su fuerza y cazan con plan: calculan cuántas hacen falta, rodean a la presa y atacan a la vez. Si son pocas, esperan y siguen enseñando. Prefieren a los depredadores, y no cazan ratas ni ratones cuando quedan tres o menos.
- **Escolopendras:** cazan solo por hambre, escriben y esquivan mejor.

### La fuga

Cada partida reparte al azar unos pocos puntos débiles en las paredes y bajo el suelo (`fuga.js`), y el programa no los muestra. Los listos los buscan de verdad: prueban un sitio, sacan una medida imprecisa, comparan notas y eligen dónde roer o cavar. Pueden equivocarse. Si se les mira de cerca disimulan, tapan la obra con serrín y otro se acerca a distraer. Con la salida abierta se escapan de noche y suelen volver con comida.

Un montón de serrín junto a la pared los delata: al tocarlo se descubre, y al tocarlo otra vez se cierra con tablas. El botón **Buscar** trae de vuelta a los que faltan. Nunca sale más de la mitad de los adultos a la vez. Hormigas y escolopendras no participan.

Los pensamientos y diálogos salen de una lista escrita a mano y se eligen según lo que ocurre; no hay ningún modelo de lenguaje detrás.

## Tiempo

Un día dura 1 minuto a velocidad 1× (`DIA` en `main.js`). Crecer, el embarazo, la vejez y la descomposición siguen el calendario; el hambre, la sed y el sueño van con el movimiento de los animales, para que les dé tiempo a comer y descansar.

## Mordiscos

Cada bocado se resta de la comida de verdad: queda el hueco con la pulpa, que se oscurece al aire. Las hormigas se llevan el trozo que arrancan. Está en `mordiscos.js`.

## Instalarlo en Windows

**[Descargar el instalador](https://github.com/Ab3lxperez/simulador-de-rata-y-raton/releases/latest/download/Rata-y-Raton-Instalador.exe)**, abrirlo y listo: crea un acceso directo en el escritorio y funciona sin internet. No lleva firma de pago, así que Windows puede avisar; pulsa «Más información» y «Ejecutar de todas formas». F11 pone la pantalla completa.

El programa está en `escritorio/` (Electron). Para sacar una versión nueva, sube el número en `escritorio/package.json` y en su `package-lock.json` (`npm version 1.0.1 --no-git-tag-version`) y llévalo a `main`: GitHub fabrica el instalador, lo prueba y lo publica.

## Abrirlo en el navegador

La página carga modelos y texturas, así que necesita un servidor local (no funciona con doble clic) y conexión para descargar three.js:

```sh
python3 -m http.server 8000 --directory web
```

Después abre <http://localhost:8000>. Requiere WebGL 2.

Se dibuja siempre con la calidad máxima (pelo hebra a hebra y efectos de cámara), así que conviene una tarjeta gráfica dedicada.

## Contenido

- `web/`: el simulador. `main.js` (conducta, necesidades e interfaz), `animal.js` (animación procedural), `pelaje.js` (sombreadores del pelo y la piel), `hebras.js` (pelo hebra a hebra), `ojos.js` (iris, párpados y venas), `camara.js` (oclusión, sombras de contacto y profundidad de campo), `mundo.js` (terrario y alimentos), `detalle.js` (corteza, barro y serrín), `fisica.js` (contactos), `familia.js` (genética y nombres), `vida.js` (peleas, peso y muerte), `restos.js` (descomposición), `hormigas.js`, `escolopendra.js`, `hormona.js` y `mordiscos.js`.
- `web/luz/`: HDRI «apartment» de Poly Haven (CC0), tomado de `@pmndrs/assets`.
- `blender/`: `roedores.py` genera los modelos con código; `roedores.blend` es la escena editable.
- `texturas_originales/`: imágenes de Higgsfield a 2K. `web/tex/` contiene las versiones de 1024 px.

## Regenerar los modelos

```sh
pip install bpy numpy scipy scikit-image
python blender/roedores.py web --solo rata
python blender/roedores.py web --solo raton
python blender/hormiga.py web
python blender/escolopendra.py web
python blender/huesos.py web
python blender/roedores.py blender --render   # roedores.blend y render.png
```
