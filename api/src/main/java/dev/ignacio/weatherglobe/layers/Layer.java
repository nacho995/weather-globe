package dev.ignacio.weatherglobe.layers;

/**
 * Una capa del globo. sealed: solo existen estos tipos y el compilador lo sabe, así que un
 * switch sobre Layer que olvide uno no compila.
 */
public sealed interface Layer permits PointLayer, CountryLayer, LineLayer, CompanyLayer {

    LayerInfo info();

    /** Nº de elementos, para la comprobación de minItems. No se serializa: no es un getter. */
    int size();
}
