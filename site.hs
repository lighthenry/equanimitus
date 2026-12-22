--------------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
import           Data.Char (isDigit)
import           Data.List (groupBy, sortBy)
import           Data.Maybe (fromMaybe)
import           Data.Monoid (mappend)
import           Data.Ord (comparing)
import           Hakyll


--------------------------------------------------------------------------------
main :: IO ()
main = hakyll $ do
    match "images/*" $ do
        route   idRoute
        compile copyFileCompiler

    match "js/script.js" $ do
        route   idRoute
        compile copyFileCompiler

    match "admin/*" $ do
        route   idRoute
        compile copyFileCompiler

    match "css/*" $ do
        route   idRoute
        compile compressCssCompiler

    match "about.md" $ do
        route   $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/about-t.html" postCtx
            >>= loadAndApplyTemplate "templates/default.html" postCtx
            >>= relativizeUrls

    match (fromList ["work.markdown", "colophon.markdown"]) $ do
        route   $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/about-t.html" defaultContext
            >>= loadAndApplyTemplate "templates/default.html" defaultContext
            >>= relativizeUrls

    match "projects/*" $ do
        route $ setExtension "html"
        compile $ do
            let projectCtx =
                    constField "pageEyebrow" "Portfolio" `mappend`
                    defaultContext
            pandocCompiler
                >>= loadAndApplyTemplate "templates/project.html" defaultContext
                >>= loadAndApplyTemplate "templates/default.html" projectCtx
                >>= relativizeUrls

    match "contact.markdown" $ do
        route $ setExtension "html"
        compile $ do
            projects <- sortBy (comparing itemIdentifier) <$> loadAll "projects/*"
            let portfolioCtx =
                    listField "projects" defaultContext (return projects) `mappend`
                    defaultContext

            pandocCompiler
                >>= loadAndApplyTemplate "templates/portfolio.html" portfolioCtx
                >>= loadAndApplyTemplate "templates/default.html" portfolioCtx
                >>= relativizeUrls

    match "posts/*" $ do
        route $ setExtension "html"
        compile $ pandocCompiler
            >>= loadAndApplyTemplate "templates/post.html"    postCtx
            >>= loadAndApplyTemplate "templates/default.html" postCtx
            >>= relativizeUrls

    create ["archive.html"] $ do
        route idRoute
        compile $ do
            posts <- recentFirst =<< loadAll "posts/*"
            taggedPosts <- mapM (\p -> do
                yr <- getPostYear (itemIdentifier p)
                return (yr, p)) posts
            let grouped =
                    map (\grp -> (fst (head grp), map snd grp)) $
                    groupBy (\a b -> fst a == fst b) taggedPosts
                groupCtx =
                    field "year" (return . fst . itemBody) `mappend`
                    listFieldWith "posts" contentsPostCtx (return . snd . itemBody)
                groupItems = map makeItem grouped
            projects <- sortBy (comparing itemIdentifier) <$> loadAll "projects/*"
            let archiveCtx =
                    listField "postGroups" groupCtx (sequence groupItems) `mappend`
                    listField "projects" defaultContext (return projects) `mappend`
                    constField "title" "Contents"                         `mappend`
                    defaultContext

            makeItem ""
                >>= loadAndApplyTemplate "templates/archive.html" archiveCtx
                >>= loadAndApplyTemplate "templates/default.html" archiveCtx
                >>= relativizeUrls


    match "index.html" $ do
        route idRoute
        compile $ do
            posts <- recentFirst =<< loadAll "posts/*"
            let indexCtx =
                    listField "posts" postCtx (return posts) `mappend`
                    constField "title" "Home"                `mappend`
                    defaultContext

            getResourceBody
                >>= applyAsTemplate indexCtx
                >>= loadAndApplyTemplate "templates/default.html" indexCtx
                >>= relativizeUrls

    match "templates/*" $ compile templateCompiler

    match "fonts/*" $ do
        route idRoute
        compile copyFileCompiler



--------------------------------------------------------------------------------
getPostYear :: MonadMetadata m => Identifier -> m String
getPostYear ident = do
    mDate <- getMetadataField ident "date"
    let fromMeta = case mDate of
            Just d | length d >= 4 && all isDigit (take 4 d) -> Just (take 4 d)
            _ -> Nothing
        fname = reverse $ takeWhile (/= '/') $ reverse (toFilePath ident)
        fromFile = if length fname >= 4 && all isDigit (take 4 fname)
                   then take 4 fname
                   else "Other"
    return $ fromMaybe fromFile fromMeta

contentsPostCtx :: Context String
contentsPostCtx =
    dateField "dateShort" "%b %e" `mappend`
    postCtx

postCtx :: Context String
postCtx =
    dateField "date" "%B %e, %Y" `mappend`
    defaultContext

