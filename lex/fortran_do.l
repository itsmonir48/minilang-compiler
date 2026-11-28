/* Lex lookahead operator '/' (trailing context, Dragon Book 3.5.4).
 * FORTRAN ignores blanks, so  DO5I=1.25  assigns 1.25 to a variable named DO5I,
 * while  DO5I=1,25  is a DO loop (label 5, I from 1 to 25). Only the comma after
 * the '=' tells them apart, so DO is a keyword only if  =...,  follows it:
 *     DO / [A-Za-z0-9]*=[A-Za-z0-9.]*,
 * The text after '/' is checked but not part of the lexeme, so the scanner reads it
 * again as the next tokens.
 */
%option noyywrap
%%
DO/[A-Za-z0-9]*=[A-Za-z0-9.]*,   { printf("KEYWORD  DO\n"); }
[A-Za-z][A-Za-z0-9]*            { printf("ID       %s\n", yytext); }
[0-9]+\.[0-9]+                  { printf("REAL     %s\n", yytext); }
[0-9]+                          { printf("NUM      %s\n", yytext); }
"="                             { printf("ASSIGN\n"); }
","                             { printf("COMMA\n"); }
[ \t]+                          ;
\n                              { printf("--\n"); }
.                               { printf("OTHER    %s\n", yytext); }
%%
int main(int argc, char **argv) {
    if (argc > 1 && !(yyin = fopen(argv[1], "r"))) { perror(argv[1]); return 1; }
    yylex();
    return 0;
}
