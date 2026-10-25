package dev.ignacio.weatherglobe.layers.hiring;

/** Plataformas de empleo con API pública de ofertas, sin clave. */
public enum JobBoard {
    GREENHOUSE("https://job-boards.greenhouse.io/"),
    LEVER("https://jobs.lever.co/"),
    ASHBY("https://jobs.ashbyhq.com/");

    private final String publicBoardPrefix;

    JobBoard(String publicBoardPrefix) {
        this.publicBoardPrefix = publicBoardPrefix;
    }

    /** Página pública de ofertas de una empresa: el enlace "Ver ofertas" del listado. */
    public String careersUrl(String board) {
        return publicBoardPrefix + board;
    }
}
